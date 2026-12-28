import { browserFetch, client } from './cloudApi';
import type { Change } from './draftSchema';

export type Connection = {
  id: string;
  /** The web address that identifies the app. Its name is only a claim. */
  client: string;
  name: string;
  songs: string[];
  drafts: boolean;
  speech: boolean;
  /** Characters of speech that it already used. */
  characters: number;
  expiresAt: string;
};
export type WaitingDraft = {
  id: string;
  version: string;
  client: string;
  name: string;
  createdAt: string;
  changes: Change[];
};

/** What the musician's own browser can ask about assistants and their drafts. */
export function assistantApi(account: string, send = browserFetch) {
  const call = client('', { 'X-ClickCue-Account': account }, send);
  return {
    app: (id: string) =>
      call<{ client_name?: string }>(`/oauth2/public-client?client_id=${encodeURIComponent(id)}`),
    /** Answers the request in the address of the page. The result says where to go next. */
    answer: (query: string, scope?: string) =>
      call<{ url: string }>('/oauth2/consent', {
        accept: scope !== undefined,
        scope,
        oauth_query: query,
      }),
    connect: (choice: Pick<Connection, 'client' | 'songs' | 'drafts' | 'speech'>) =>
      call<{ id: string }>('/assistants', choice),
    list: () => call<Connection[]>('/assistants'),
    disconnect: (id: string) => call<unknown>(`/assistants/${id}/delete`, {}),
    drafts: (project: string) => call<WaitingDraft[]>(`/projects/${project}/drafts`),
    /** The audio keys of the speech that assistants generated for drafts of this song. */
    speech: (project: string) => call<string[]>(`/projects/${project}/speech`),
    recording: (project: string, key: string) =>
      call<{ base64: string }>(`/projects/${project}/speech/${key}`),
    /** Ends a draft. The song only changes through a new version of it. */
    answerDraft: (project: string, id: string) =>
      call<unknown>(`/projects/${project}/drafts/${id}/answer`, {}),
  };
}

export type AssistantApi = ReturnType<typeof assistantApi>;
