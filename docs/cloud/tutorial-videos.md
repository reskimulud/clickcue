# Tutorial video hosting

Design decision for [#41](https://github.com/reskimulud/clickcue/issues/41), part of [phase 6](https://github.com/reskimulud/clickcue/issues/35). Prices and videos were checked on 28 December 2026.

## Decision

**Tutorial videos stay on YouTube.** Moving them to Cloudflare R2 is deferred, and no R2 player was built.

R2 would cost almost nothing at this size, so cost is not the reason. YouTube already does the work that we would have to take over:

- It serves each video in several qualities and picks one for the connection.
- It provides the player, the caption menu and the controls.
- It needs no domain, bucket, upload steps or monitoring from us.

The library is also small. It has 11 videos, 28 minutes and 34 seconds in total, with 78 views so far.

**Look again when** YouTube removes a video or restricts embedding, musicians report that they cannot reach YouTube, or lessons need video without a connection.

## Data flow

```mermaid
flowchart LR
  subgraph Browser
    Lesson["Lesson<br/>steps · screenshots · poster"]
    Player["YouTube player"]
  end
  Web["ClickCue web app"] --> Lesson
  Lesson -- "after Play" --> Player
  YouTube["youtube-nocookie.com<br/>video · captions"] --> Player
  Lesson -. "Watch on YouTube" .-> Page["youtube.com"]
```

The poster is a local file. The browser contacts YouTube only after someone presses Play or follows the link.

## Cost

| Plays a month | Traffic | Reads from R2 | R2 | YouTube |
| ---: | ---: | ---: | ---: | ---: |
| 100 | 10 GB | 2,000 | $0 | $0 |
| 1,000 | 100 GB | 20,000 | $0 | $0 |
| 10,000 | 1 TB | 200,000 | $0 | $0 |

This assumes 1080p files at 5 Mbps, which is 1.1 GB for the library and about 100 MB for each full play, and 20 range requests per play. Each extra quality adds storage.

[R2 pricing](https://developers.cloudflare.com/r2/pricing/) includes 10 GB of storage and 10 million reads a month, and outgoing traffic is free. That covers about four hours of video at this quality. Beyond it, storage costs $0.0185 per GB each month for subscriptions that start in 2027.

R2 itself is free here, but its `r2.dev` address is [not meant for production](https://developers.cloudflare.com/r2/buckets/public-buckets/). ClickCue would also need its own domain managed by Cloudflare.

## Options compared

| | YouTube | Cloudflare R2 |
| --- | --- | --- |
| Video quality | Adapts to the connection | One file, or several that we encode and switch |
| Captions | Uploaded once for each language | Our own WebVTT files and caption menu |
| Accessible controls | Provided by YouTube | Browser controls, or a player that we test ourselves |
| Privacy | YouTube receives viewer data after Play | Only our storage provider is involved |
| Reach | Can be found on YouTube, but some networks block it | Reachable wherever our domain is |
| Upkeep | Replace an ID when a video changes | Encoding, uploads, cache rules, domain and usage alerts |

## Privacy

The player uses YouTube's [privacy-enhanced mode](https://support.google.com/youtube/answer/171780?hl=en). A view does not personalize what the viewer sees on YouTube, and any ads are not personalized. YouTube still receives the viewer's network address and the page's origin.

## Media rights

The maintainer confirmed on 28 December 2026 that the videos contain no music and that the narration comes from a free text-to-speech voice without license restrictions. The originals and captions are backed up outside this repository.

## When a video changes or disappears

The lesson keeps working without its video, because every step is also written out.

1. Upload the backup to the ClickCue channel. Allow embedding and add the English and Indonesian captions.
2. Replace the ID in the lesson under [tutorial/chapters](../../apps/web/src/content/tutorial/chapters), or in [introductionVideo.ts](../../apps/web/src/content/tutorial/introductionVideo.ts). Update the expected ID in [tutorial.test.ts](../../apps/web/tests/tutorial.test.ts).
3. Until a replacement is ready, remove the `video` field from the lesson. The introduction video also appears on the landing page, so replace that one first.
4. Play the lesson in both languages. Check the captions, seeking, the keyboard and a phone layout.

**Rollback.** Nothing in production changes with this decision. To move later, add R2 next to YouTube for one lesson and keep the YouTube ID until the new player has been reviewed.

## Evidence

| Check | Result |
| --- | --- |
| All 11 videos | Public, embeddable, with English and Indonesian captions that are not auto-generated |
| Before Play | No request to YouTube on the production site |
| Languages | The player and its captions follow the guide language in English and Indonesian |
| Seeking and pausing by keyboard | Work once a control in the player has focus |
| Phone layout, 390 pixels wide | The controls fit and the page does not scroll sideways |
| Cookies | None after a few seconds of playback in a fresh Chrome profile |
| YouTube blocked | The steps and the link remain. [A browser test](../../apps/web/e2e/navigation.spec.ts) covers this and the language settings. |

The player was checked with one lesson in Chrome on macOS.

**Known gap.** ClickCue moves focus to the player before YouTube has loaded, so the focus does not arrive. The first Tab goes to **Watch on YouTube**, and Shift+Tab goes back into the player. Moving the focus after the player loads fixed this in a trial.

**Not tested.** Safari, Firefox, screen readers, physical phones, ads and networks that block YouTube.
