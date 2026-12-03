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
  stripStructureBlocks?: boolean;
  packIconFile?: File | null;
  structures: StructureEntry[];
  defaultBlueprintPng: ArrayBuffer;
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

/**
 * Generates a lightweight Expansion .mcaddon ZIP archive that requires
 * ALN:StructurePlacer (Core) from CurseForge.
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

  const bpManifest = {
    format_version: 2,
    header: {
      name: `${packName} BP (v1.0.0)`,
      description: `${description} (Requires ALN:StructurePlacer) by ${author}`,
      uuid: bpHeaderUuid,
      version: [1, 0, 0],
      min_engine_version: [1, 26, 60],
    },
    modules: [
      {
        type: "data",
        uuid: bpScriptUuid,
        version: [1, 0, 0],
      },
    ],
    dependencies: [
      {
        uuid: rpHeaderUuid,
        version: [1, 0, 0],
      },
      {
        uuid: CORE_BP_UUID,
        version: [1, 0, 0],
      },
    ],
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
