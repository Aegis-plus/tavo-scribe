# Scribe

![Scribe: create Tavo characters, personas and lorebooks by chatting](docs/banner.png)

A [Tavo](https://docs.tavoai.dev/) plugin for creating and managing characters, personas and lorebooks by chatting with an AI assistant.

- Drafts characters, personas and lorebooks from a short description
- Edits items you already have, with changes marked word by word
- Turns the open roleplay chat into a lorebook
- Adds lorebooks, personas and characters to the open chat

Every change appears as a card first. Nothing in your library changes until you save it.

## Screenshots

| Create | Edit | Manage |
|---|---|---|
| <img src="docs/screen-create.png" width="250" alt="Card for a new character"> | <img src="docs/screen-edit.png" width="250" alt="Lorebook changes marked word by word"> | <img src="docs/screen-manage.png" width="250" alt="Card that adds a persona and a lorebook to the chat"> |

The conversations shown are demo examples.

## Install

1. Download the `.tpg` file from this repository's **Releases** page.
2. In Tavo, open **More → Plugins → Install → Import plugin from file**.
3. Open a chat that uses **Advanced Rendering**, then tap **+ → Open Scribe**.

Items and messages Scribe reads are sent to the AI model it uses.

## Use a different model

By default Scribe uses the model of the open chat. To give it its own:

1. In Scribe, open settings and set **Model for Scribe** to **Another model**.
2. Enter the API address, for example `https://openrouter.ai/api/v1`, and the exact model ID.
3. Enter your API key.

Any OpenAI-compatible service that accepts requests from web apps works. The key is stored in the plugin settings, where it stays visible, and is sent only to that address.

## Release a new version

1. Raise `version` in `plugin/manifest.json`, for example to `1.1.0`.
2. In the same file, change the `releaseNotes` key to `releaseNotes.1_1_0`.
3. Write the notes under that key in every file in `plugin/locales/`, replacing the old ones.
4. Push to `main`.

GitHub Actions runs the tests, packs the `.tpg`, then creates the tag and the release. A push without a new version is only tested.

## Development

| Path | Contents |
|---|---|
| `plugin/entry.js` | Agent engine: prompt, library access, saving |
| `plugin/ui/panel.html` | Chat panel and cards |
| `plugin/locales/` | Interface text |
| `tests/` | Tests with a fake Tavo and prepared AI answers |
| `docs/`, `scripts/art.js` | Banner and screenshots, and the script that draws them |

```bash
npm ci
npx playwright install chromium
npm test
npm run build   # writes to dist/
npm run art     # redraws the icon, cover, banner and screenshots
```
