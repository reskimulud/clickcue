import { createHmac, randomUUID } from 'node:crypto';
import { HttpException, Inject, Injectable } from '@nestjs/common';
import { AccountDatabase } from '../accounts/account-database.js';
import { speechLimit } from '../contracts/speech.js';
import { parseClip } from '../contracts/mp3.js';
import { TtsService } from '../tts/tts.service.js';
import type { SpeechInput } from './draft.dto.js';
import { DraftService, lockProject, ToolError } from './draft.service.js';
import type { Access } from './mcp.model.js';
import { requests, SpeechError, speechLifetime } from './speech.model.js';

type Line = ReturnType<typeof requests>[number];

@Injectable()
export class SpeechService {
  constructor(
    @Inject(AccountDatabase) private readonly store: AccountDatabase,
    @Inject(DraftService) private readonly drafts: DraftService,
    @Inject(TtsService) private readonly tts: TtsService,
  ) {}

  // Claim only missing keys. The row lock ends before any Redis or Google call.
  private reserve(
    access: Access,
    projectId: string,
    head: string,
    lines: Line[],
    lengths: Map<string, number>,
  ) {
    return this.store.required.client.$transaction(async (tx) => {
      const project = await lockProject(tx, access.userId, projectId);
      if (!project) throw new ToolError('SONG_NOT_FOUND');
      if (project.head !== head) throw new ToolError('SONG_CHANGED');
      const unique = new Map(
        lines.filter((line) => !lengths.get(line.key)).map((line) => [line.key, line]),
      );
      const now = new Date();
      const keys = [...unique.keys()];
      const where = { projectId, key: { in: keys } };
      const cached = await tx.draftSpeech.findMany({
        where: { ...where, expiresAt: { gt: now } },
        select: { key: true, milliseconds: true, claim: true },
      });
      for (const row of cached) {
        if (row.claim) throw new SpeechError('SPEECH_BUSY');
        lengths.set(row.key, row.milliseconds);
        unique.delete(row.key);
      }
      const missing = [...unique.values()];
      const needed = missing.reduce((n, line) => n + line.input.text.length, 0);
      const live = { gt: now };
      const grant = {
        id: access.id,
        userId: access.userId,
        clientId: access.clientId,
        drafts: true,
        speech: true,
        expiresAt: live,
        session: { userId: access.userId, expiresAt: live },
        client: { OR: [{ disabled: false }, { disabled: null }] },
        songs: { some: { projectId } },
      };
      // Different songs on the same connection still compete for a single balance.
      const [updated] = await tx.assistant.updateManyAndReturn({
        where: { ...grant, characters: { lte: speechLimit - needed } },
        data: { characters: { increment: needed } },
        select: { characters: true },
      });
      if (!updated) {
        const current = await tx.assistant.findFirst({
          where: grant,
          select: { characters: true },
        });
        if (!current) throw new SpeechError('SPEECH_NOT_ALLOWED');
        throw new SpeechError('SPEECH_LIMIT', speechLimit - current.characters);
      }
      const claim = randomUUID();
      if (needed) {
        await tx.draftSpeech.deleteMany({ where: { ...where, expiresAt: { lte: now } } });
        const expiresAt = new Date(Date.now() + 120000);
        await tx.draftSpeech.createMany({
          data: missing.map(({ key }) => ({ projectId, key, claim, expiresAt })),
        });
      }
      return { claim, missing, needed, charactersLeft: speechLimit - updated.characters };
    });
  }

  async generate(access: Access, { song: projectId, lines }: SpeechInput) {
    if (
      !access.drafts ||
      !access.speech ||
      process.env.MCP_SPEECH_ENABLED !== 'true' ||
      process.env.MCP_DRAFTS_ENABLED !== 'true'
    )
      throw new SpeechError('SPEECH_NOT_ALLOWED');
    const { head, song, lengths: recorded } = await this.drafts.speechSource(access, projectId);
    const all = requests(song, lines, recorded);
    const lengths = new Map<string, number>();
    for (const { key, duration } of all) if (duration) lengths.set(key, duration);
    const { missing, claim, needed, charactersLeft } = await this.reserve(
      access,
      projectId,
      head,
      all,
      lengths,
    );
    if (needed) {
      const { client: db, secret } = this.store.required;
      const bucket = createHmac('sha256', secret).update(access.userId).digest('hex');
      let results;
      try {
        results = await this.tts.synthesizeAssistant(
          missing.map((line) => line.input),
          bucket,
        );
      } catch (error) {
        // A rejected batch never reached Google. Return this reservation only
        // to the original grant, never to a replacement connection.
        await db.$transaction([
          db.draftSpeech.deleteMany({ where: { projectId, claim } }),
          db.assistant.updateMany({
            where: { id: access.id },
            data: { characters: { decrement: needed } },
          }),
        ]);
        throw new SpeechError(
          error instanceof HttpException && error.getStatus() === 429
            ? 'SPEECH_THROTTLED'
            : 'SPEECH_UNAVAILABLE',
          charactersLeft + needed,
        );
      }
      const saved = await Promise.allSettled(
        results.map(async (result, index) => {
          if (result.status !== 'fulfilled') return;
          const clip = parseClip(result.value.audioBase64);
          if (!clip) return;
          const { key } = missing[index];
          const { count } = await db.draftSpeech.updateMany({
            where: { projectId, key, claim },
            data: {
              claim: null,
              audio: clip.audio,
              milliseconds: clip.milliseconds,
              expiresAt: new Date(Date.now() + speechLifetime),
            },
          });
          if (count) lengths.set(key, clip.milliseconds);
        }),
      );
      // A failed provider call can still be billed. Keep successful siblings
      // and release only unfinished keys so a retry can complete the batch.
      if (saved.some((s) => s.status === 'rejected') || missing.some((m) => !lengths.get(m.key))) {
        await db.draftSpeech.deleteMany({ where: { projectId, claim } });
        throw new SpeechError('SPEECH_UNAVAILABLE', charactersLeft);
      }
    }
    return {
      lines: all.map(({ key }, i) => ({ text: lines[i].text, seconds: lengths.get(key)! / 1000 })),
      charactersLeft,
    };
  }
}
