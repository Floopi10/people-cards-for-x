# People Cards for X

Hover any `@handle` in your notes. A card shows who they are on X right now, what they posted last, and every note where you mentioned them. You don't sign in and you don't need an API key.

![Mockup of a card over a note, with a made-up person](media/card.png)

If you write about people you know from X, your notes fill up with handles that mean nothing three months later. This gives each of them a face, a context and a place for one line you want to remember.

## What's on the card

- **From X:** name, verification badge (blue for people, gold for companies, grey for governments), bio, follower count and the latest post.
- **From you:** one line to remember them by, and a **Talked today** button. The card then counts the days since.
- **From your vault:** the notes that mention them, most recently edited first. Click one to jump to the line.

Your line and the date are saved in a normal note, `People/@handle.md`, as two properties, `memo` and `talked`. They are yours even if you remove the plugin. The note is created only when you write something, press the button or open it.

Links like `https://x.com/handle` get a card too.

## Everyone in one list

Click the contact icon in the left ribbon to see all people from your notes, the most mentioned first. The clock button flips the list to the ones you haven't talked to for the longest time.

## Good to know

- A handle says nothing about which app it belongs to. The plugin skips ones written right after "Telegram:", "Discord:" and similar, but it can still show an X account for someone's Telegram name. Press **Not an X person** to hide that handle.
- Code, emails and package names are left alone.
- If you keep imported bookmarks or archives, add those folders to **Folders to leave out** in settings.
- Profiles are kept for a day, so a follower count can be up to 24 hours old.
- Desktop only for now, Obsidian 1.8 or newer.

## What it sends

Your notes are read on your computer and never leave it.

When you hover a handle for the first time that day, the plugin loads that person's public page from x.com, the same one any visitor sees. X therefore sees a request for that profile from your network. Nothing is loaded until you hover. Avatars come from X's image server. There is no server of mine and no tracking.

X's terms restrict automated reading. The plugin only loads a page when you point at a person and uses no account. X changes its pages now and then, so if cards stop loading for everyone, open an issue.

## Install

It is not in the community plugin list yet.

**With BRAT**

1. Install [BRAT](https://github.com/TfTHacker/obsidian42-brat) from Community plugins.
2. Run "BRAT: Add a beta plugin" and paste `Floopi10/people-cards-for-x`.

**By hand**

1. Download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/Floopi10/people-cards-for-x/releases/latest).
2. Put them in `<your vault>/.obsidian/plugins/people-cards-for-x/`.
3. Turn the plugin on in Settings, Community plugins.

## Build it yourself

```bash
npm install
npm test
npm run build
```

The built plugin lands in `dist/`.

## License

MIT. Made by [@fluixoo](https://x.com/fluixoo). Not affiliated with X or Obsidian.
