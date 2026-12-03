import JSZip from "jszip";
import { stripStructureBlocksFromMcstructure } from "./mcstructureNbt";

export interface StructureEntry {
  id: string;
  file: File;
  slug: string;
  displayName: string;
  iconFile?: File | null;
  iconPreviewUrl?: string | null;
}

export function generateDevNamespace(): string {
  const letters = "abcdefghijklmnopqrstuvwxyz";
  let out = "";
  for (let i = 0; i < 5; i += 1) {
    out += letters[Math.floor(Math.random() * letters.length)];
  }
  return out;
}

/**
 * Resizes an uploaded image file to an exact square PNG (e.g. 16x16 for item icons).
 */
async function resizeImageToPng(file: File, size: number): Promise<ArrayBuffer> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    return file.arrayBuffer();
  }
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, size, size);
  ctx.drawImage(bitmap, 0, 0, size, size);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png")
  );
  if (!blob) return file.arrayBuffer();
  return blob.arrayBuffer();
}

export interface AddonBuildOptions {
  packName: string;
  author: string;
  description: string;
  namespace?: string;
  expansionMode?: boolean;
  consumeInSurvival: boolean;
  includeEntities: boolean;
  stripStructureBlocks?: boolean;
  packIconFile?: File | null;
  structures: StructureEntry[];
  defaultBlueprintPng: ArrayBuffer;
  defaultUndoPng: ArrayBuffer;
}

const CORE_BP_UUID = "b8c4e120-7f1a-4c3e-9a21-5d8e3f10a101";

/**
 * Converts a filename into a valid Minecraft Bedrock identifier slug.
 */
export function toValidSlug(rawName: string, usedSlugs: Set<string>): string {
  const base = rawName
    .replace(/\.mcstructure$/i, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "") || "structure";

  let candidate = /^[a-z]/.test(candidateName(base)) ? base : `s_${base}`;
  let counter = 2;
  while (usedSlugs.has(candidate) || candidate === "undo_tool") {
    candidate = `${base}_${counter}`;
    counter += 1;
  }
  usedSlugs.add(candidate);
  return candidate;
}

function candidateName(s: string): string {
  return s;
}

/**
 * Converts a filename into a readable item display name.
 */
export function toDisplayName(rawName: string): string {
  return rawName
    .replace(/\.mcstructure$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase()) || "Custom Structure";
}

function buildMainJs(consumeInSurvival: boolean, includeEntities: boolean, namespace: string): string {
  return `import {
  world,
  system,
  GameMode,
  StructureRotation,
  StructureSaveMode,
  Direction,
  EntityEquippableComponent,
  EquipmentSlot,
} from "@minecraft/server";

const STRUCTURE_PREFIX = "${namespace}:";
const UNDO_ITEM_ID = "${namespace}:undo_tool";
const MAX_UNDO_HISTORY = 5;
const CONSUME_IN_SURVIVAL = ${consumeInSurvival ? "true" : "false"};
const INCLUDE_ENTITIES = ${includeEntities ? "true" : "false"};

const undoHistory = new Map();

function getCardinalRotation(yaw) {
  const normalized = ((yaw % 360) + 360) % 360;
  if (normalized >= 315 || normalized < 45) {
    return { cardinal: "South", rotation: StructureRotation.None };
  }
  if (normalized >= 45 && normalized < 135) {
    return { cardinal: "West", rotation: StructureRotation.Rotate90 };
  }
  if (normalized >= 135 && normalized < 225) {
    return { cardinal: "North", rotation: StructureRotation.Rotate180 };
  }
  return { cardinal: "East", rotation: StructureRotation.Rotate270 };
}

function getPlacementOrigin(blockLoc, face) {
  const origin = { x: blockLoc.x, y: blockLoc.y, z: blockLoc.z };
  if (face === Direction.Up) origin.y += 1;
  else if (face === Direction.Down) origin.y -= 1;
  else if (face === Direction.North) origin.z -= 1;
  else if (face === Direction.South) origin.z += 1;
  else if (face === Direction.West) origin.x -= 1;
  else if (face === Direction.East) origin.x += 1;
  return origin;
}

function getRotatedSize(size, rotation) {
  if (rotation === StructureRotation.Rotate90 || rotation === StructureRotation.Rotate270) {
    return { x: size.z, y: size.y, z: size.x };
  }
  return { x: size.x, y: size.y, z: size.z };
}

function spawnBoundingBoxPreview(dimension, origin, size) {
  const maxX = origin.x + size.x;
  const maxY = origin.y + size.y;
  const maxZ = origin.z + size.z;
  const step = Math.max(1, Math.floor(Math.max(size.x, size.y, size.z) / 16));

  const trySpawn = (x, y, z) => {
    try {
      dimension.spawnParticle("minecraft:villager_happy", { x, y, z });
    } catch {}
  };

  for (let x = origin.x; x <= maxX; x += step) {
    trySpawn(x, origin.y + 0.1, origin.z);
    trySpawn(x, origin.y + 0.1, maxZ);
    trySpawn(x, maxY, origin.z);
    trySpawn(x, maxY, maxZ);
  }
  for (let z = origin.z; z <= maxZ; z += step) {
    trySpawn(origin.x, origin.y + 0.1, z);
    trySpawn(maxX, origin.y + 0.1, z);
    trySpawn(origin.x, maxY, z);
    trySpawn(maxX, maxY, z);
  }
  for (let y = origin.y; y <= maxY; y += step) {
    trySpawn(origin.x, y, origin.z);
    trySpawn(maxX, y, origin.z);
    trySpawn(origin.x, y, maxZ);
    trySpawn(maxX, y, maxZ);
  }
}

function consumeHeldItem(player) {
  if (!CONSUME_IN_SURVIVAL || player.getGameMode() === GameMode.Creative) return;
  const equippable = player.getComponent(EntityEquippableComponent.componentId);
  if (!equippable) return;
  const held = equippable.getEquipment(EquipmentSlot.Mainhand);
  if (!held) return;
  if (held.amount > 1) {
    held.amount -= 1;
    equippable.setEquipment(EquipmentSlot.Mainhand, held);
  } else {
    equippable.setEquipment(EquipmentSlot.Mainhand, undefined);
  }
}

function clearDroppedLootInBounds(dimension, origin, size) {
  const center = {
    x: origin.x + size.x / 2,
    y: origin.y + size.y / 2,
    z: origin.z + size.z / 2,
  };
  const radius = Math.ceil(Math.hypot(size.x, size.y, size.z) / 2) + 2;
  const items = dimension.getEntities({
    type: "minecraft:item",
    location: center,
    maxDistance: radius,
  });
  for (const item of items) {
    const loc = item.location;
    if (
      loc.x >= origin.x - 1 &&
      loc.x <= origin.x + size.x + 1 &&
      loc.y >= origin.y - 1 &&
      loc.y <= origin.y + size.y + 1 &&
      loc.z >= origin.z - 1 &&
      loc.z <= origin.z + size.z + 1
    ) {
      item.remove();
    }
  }
}

function undoLastPlacement(player) {
  const stack = undoHistory.get(player.id);
  if (!stack || stack.length === 0) {
    player.onScreenDisplay.setActionBar("§cNothing to undo.");
    return;
  }

  const entry = stack.pop();
  try {
    const dimension = world.getDimension(entry.dimensionId);
    world.structureManager.place(entry.undoId, dimension, entry.origin, {
      includeBlocks: true,
      includeEntities: true,
    });
    clearDroppedLootInBounds(dimension, entry.origin, entry.size);
    system.run(() => {
      try {
        clearDroppedLootInBounds(dimension, entry.origin, entry.size);
      } catch {}
    });
    world.structureManager.delete(entry.undoId);
    player.playSound("random.pop");
    player.onScreenDisplay.setActionBar(\`§aUndid placement of §e\${entry.structureId.replace(STRUCTURE_PREFIX, "")}\`);
  } catch (err) {
    player.onScreenDisplay.setActionBar(\`§cUndo failed: \${err?.message ?? "area unavailable"}\`);
  }
}

function handleStructureUse(player, block, blockFace, structureId) {
  const packIds = world.structureManager.getPackStructureIds();
  const structure = world.structureManager.get(structureId);
  if (!structure && !packIds.includes(structureId)) {
    player.onScreenDisplay.setActionBar(\`§cStructure not found: \${structureId}\`);
    return;
  }

  const origin = getPlacementOrigin(block.location, blockFace);
  const { cardinal, rotation } = getCardinalRotation(player.getRotation().y);
  const baseSize = structure?.size ?? { x: 5, y: 5, z: 5 };
  const rotatedSize = getRotatedSize(baseSize, rotation);
  const shortName = structureId.replace(STRUCTURE_PREFIX, "");

  if (player.isSneaking) {
    spawnBoundingBoxPreview(player.dimension, origin, rotatedSize);
    const sizeLabel = structure ? \`\${rotatedSize.x}x\${rotatedSize.y}x\${rotatedSize.z}\` : "pack";
    player.onScreenDisplay.setActionBar(
      \`§bPreview: §f\${shortName} §7(\${sizeLabel}) §e[\${cardinal}]\`
    );
    return;
  }

  const undoId = \`aln_undo:\${player.id.slice(-8)}_\${Date.now()}\`;
  const undoSpan = structure ? rotatedSize : { x: 16, y: 16, z: 16 };
  const end = {
    x: origin.x + undoSpan.x - 1,
    y: origin.y + undoSpan.y - 1,
    z: origin.z + undoSpan.z - 1,
  };

  let savedUndo = false;
  try {
    world.structureManager.createFromWorld(undoId, player.dimension, origin, end, {
      includeBlocks: true,
      includeEntities: INCLUDE_ENTITIES,
      saveMode: StructureSaveMode.Memory,
    });
    savedUndo = true;
  } catch {}

  try {
    world.structureManager.place(structureId, player.dimension, origin, {
      rotation,
      includeBlocks: true,
      includeEntities: INCLUDE_ENTITIES,
    });

    if (savedUndo) {
      const stack = undoHistory.get(player.id) ?? [];
      stack.push({
        undoId,
        dimensionId: player.dimension.id,
        origin,
        size: undoSpan,
        structureId,
      });
      while (stack.length > MAX_UNDO_HISTORY) {
        const oldest = stack.shift();
        if (oldest) {
          try {
            world.structureManager.delete(oldest.undoId);
          } catch {}
        }
      }
      undoHistory.set(player.id, stack);
    }

    consumeHeldItem(player);
    player.playSound("random.anvil_use");
    player.onScreenDisplay.setActionBar(\`§aPlaced §f\${shortName} §e[\${cardinal}]\`);
  } catch (err) {
    if (savedUndo) {
      try {
        world.structureManager.delete(undoId);
      } catch {}
    }
    player.onScreenDisplay.setActionBar(\`§cFailed to place structure: \${err?.message ?? "out of bounds"}\`);
  }
}

world.afterEvents.itemUse.subscribe((ev) => {
  const { itemStack, source } = ev;
  if (!itemStack || !source) return;

  if (itemStack.typeId === UNDO_ITEM_ID) {
    undoLastPlacement(source);
    return;
  }

  if (itemStack.typeId.startsWith(STRUCTURE_PREFIX)) {
    const hit = source.getBlockFromViewDirection({ maxDistance: 12 });
    if (!hit) {
      source.onScreenDisplay.setActionBar("§cAim at a block within 12 blocks.");
      return;
    }
    handleStructureUse(source, hit.block, hit.face, itemStack.typeId);
  }
});
`;
}

/**
 * Generates a complete .mcaddon ZIP archive containing Behavior Pack and Resource Pack.
 */
export async function generateMcaddon(options: AddonBuildOptions): Promise<Blob> {
  const zip = new JSZip();
  const bp = zip.folder("behavior_pack");
  const rp = zip.folder("resource_pack");
  if (!bp || !rp) {
    throw new Error("Failed to initialize .mcaddon archive folders.");
  }

  const bpHeaderUuid = crypto.randomUUID();
  const bpScriptUuid = crypto.randomUUID();
  const rpHeaderUuid = crypto.randomUUID();
  const rpModuleUuid = crypto.randomUUID();

  const packName = options.packName.trim() || "Custom Structure Placer";
  const author = options.author.trim() || "ALNStudios";
  const description =
    options.description.trim() ||
    "Custom .mcstructure placer addon built with MC Structure Placer Builder.";
  const ns =
    (options.namespace ?? "").toLowerCase().replace(/[^a-z]/g, "").slice(0, 5) ||
    generateDevNamespace();

  const isExpansion = options.expansionMode !== false;

  const bpDependencies: Array<Record<string, unknown>> = [
    {
      uuid: rpHeaderUuid,
      version: [1, 0, 0],
    },
  ];
  if (isExpansion) {
    bpDependencies.push({
      uuid: CORE_BP_UUID,
      version: [1, 0, 0],
    });
  } else {
    bpDependencies.push({
      module_name: "@minecraft/server",
      version: "2.11.0",
    });
  }

  const bpManifest: Record<string, unknown> = {
    format_version: 2,
    header: {
      name: `${packName} BP (v1.0.0)`,
      description: isExpansion
        ? `${description} (Requires ALN:StructurePlacer) by ${author}`
        : `${description} by ${author}`,
      uuid: bpHeaderUuid,
      version: [1, 0, 0],
      min_engine_version: [1, 26, 60],
    },
    modules: isExpansion
      ? [
          {
            type: "data",
            uuid: bpScriptUuid,
            version: [1, 0, 0],
          },
        ]
      : [
          {
            type: "script",
            language: "javascript",
            entry: "scripts/main.js",
            uuid: bpScriptUuid,
            version: [1, 0, 0],
          },
        ],
    dependencies: bpDependencies,
    metadata: {
      authors: [author],
      product_type: "addon",
      version: "1.0.0",
    },
  };

  bp.file("manifest.json", JSON.stringify(bpManifest, null, 2));

  rp.file(
    "manifest.json",
    JSON.stringify(
      {
        format_version: 2,
        header: {
          name: `${packName} RP (v1.0.0)`,
          description: `Resource pack for ${packName} by ${author}`,
          uuid: rpHeaderUuid,
          version: [1, 0, 0],
          min_engine_version: [1, 26, 60],
        },
        modules: [
          {
            type: "resources",
            uuid: rpModuleUuid,
            version: [1, 0, 0],
          },
        ],
        metadata: {
          authors: [author],
          product_type: "addon",
          version: "1.0.0",
        },
      },
      null,
      2
    )
  );

  // Pack icons (64x64 PNG)
  const packIconBuffer = options.packIconFile
    ? await resizeImageToPng(options.packIconFile, 64)
    : options.defaultBlueprintPng;
  bp.file("pack_icon.png", packIconBuffer);
  rp.file("pack_icon.png", packIconBuffer);

  const textureData: Record<string, { textures: string }> = {
    aln_struct_blueprint: { textures: "textures/items/aln_struct_blueprint" },
  };
  rp.file("textures/items/aln_struct_blueprint.png", options.defaultBlueprintPng);

  const langLines: string[] = [];

  if (!isExpansion) {
    bp.file("scripts/main.js", buildMainJs(options.consumeInSurvival, options.includeEntities, ns));
    bp.file(
      "scripts/lib/README.md",
      `# ${packName} Scripts\n\nPlaces bundled .mcstructure files as custom ${ns}:* items with automatic N/E/S/W rotation, sneak particle preview, and per-player undo.\n`
    );
    bp.file(
      "items/undo_tool.json",
      JSON.stringify(
        {
          format_version: "1.26.60",
          "minecraft:item": {
            description: {
              identifier: `${ns}:undo_tool`,
              menu_category: { category: "items" },
            },
            components: {
              "minecraft:max_stack_size": 1,
              "minecraft:icon": "aln_struct_undo",
              "minecraft:display_name": {
                value: `item.${ns}:undo_tool.name`,
              },
            },
          },
        },
        null,
        2
      )
    );
    textureData.aln_struct_undo = { textures: "textures/items/aln_struct_undo" };
    rp.file("textures/items/aln_struct_undo.png", options.defaultUndoPng);
    langLines.push(`item.${ns}:undo_tool.name=§cUndo Last Structure`);
  }

  for (const entry of options.structures) {
    const rawStructBytes = await entry.file.arrayBuffer();
    const structBytes =
      options.stripStructureBlocks !== false
        ? stripStructureBlocksFromMcstructure(rawStructBytes)
        : rawStructBytes;
    bp.file(`structures/${ns}/${entry.slug}.mcstructure`, structBytes);

    let iconKey = "aln_struct_blueprint";
    if (entry.iconFile) {
      iconKey = `aln_struct_${entry.slug}`;
      const iconBytes = await resizeImageToPng(entry.iconFile, 16);
      rp.file(`textures/items/${iconKey}.png`, iconBytes);
      textureData[iconKey] = { textures: `textures/items/${iconKey}` };
    }

    bp.file(
      `items/${entry.slug}.json`,
      JSON.stringify(
        {
          format_version: "1.26.60",
          "minecraft:item": {
            description: {
              identifier: `${ns}:${entry.slug}`,
              menu_category: { category: "items" },
            },
            components: {
              "minecraft:max_stack_size": 64,
              "minecraft:icon": iconKey,
              "minecraft:display_name": {
                value: `item.${ns}:${entry.slug}.name`,
              },
            },
          },
        },
        null,
        2
      )
    );

    langLines.push(`item.${ns}:${entry.slug}.name=§bStructure: ${entry.displayName}`);
  }

  rp.file(
    "textures/item_texture.json",
    JSON.stringify(
      {
        resource_pack_name: packName,
        texture_name: "atlas.items",
        texture_data: textureData,
      },
      null,
      2
    )
  );

  rp.file("texts/languages.json", JSON.stringify(["en_US"], null, 2));
  rp.file("texts/en_US.lang", langLines.join("\n") + "\n");

  const bytes = await zip.generateAsync({ type: "uint8array" });
  return new Blob([bytes.buffer as ArrayBuffer], { type: "application/octet-stream" });
}
