# MC Structure Placer Builder

A Next.js web app (deployable on Vercel) that turns multiple Minecraft Bedrock `.mcstructure` files into a ready-to-play `.mcaddon` pack.

## Features

- Upload multiple `.mcstructure` files via drag-and-drop.
- Each `.mcstructure` becomes its own placeable inventory item (`aln_struct:<slug>`).
- **Auto N/E/S/W Rotation**: Structures rotate automatically to match the player's cardinal facing direction.
- **Sneak Preview**: Sneak + Use draws a particle bounding-box outline with dimensions and facing.
- **Built-in Undo Tool**: Includes `aln_struct:undo_tool` to revert up to 5 recent placements per player.
- Optional custom PNG icons per structure and custom `pack_icon.png`.

## Local Development

```bash
npm install
npm run dev
```

## Deploy to Vercel

Import this repository in [Vercel](https://vercel.com/new) — Next.js is detected automatically with zero extra configuration.
