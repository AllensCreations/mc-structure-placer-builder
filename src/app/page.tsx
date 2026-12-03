"use client";

import React, { useState, useRef } from "react";
import {
  Upload,
  Download,
  Trash2,
  Box,
  Compass,
  RotateCcw,
  ImagePlus,
  CheckCircle2,
  Hammer,
} from "lucide-react";
import {
  generateDevNamespace,
  generateMcaddon,
  toDisplayName,
  toValidSlug,
  type StructureEntry,
} from "@/lib/addonTemplate";

export default function HomePage() {
  const [packName, setPackName] = useState("My Structure Pack");
  const [author, setAuthor] = useState("ALNStudios");
  const [description, setDescription] = useState(
    "Custom .mcstructure placer addon with N/E/S/W rotation, sneak preview, and undo."
  );
  const [expansionMode, setExpansionMode] = useState(true);
  const [consumeInSurvival, setConsumeInSurvival] = useState(true);
  const [includeEntities, setIncludeEntities] = useState(true);
  const [stripStructureBlocks, setStripStructureBlocks] = useState(true);
  const [packIconFile, setPackIconFile] = useState<File | null>(null);
  const [packIconPreview, setPackIconPreview] = useState<string | null>(null);
  const [structures, setStructures] = useState<StructureEntry[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isBuilding, setIsBuilding] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const addFiles = (fileList: FileList | null) => {
    if (!fileList) return;
    setErrorMessage(null);
    setStatusMessage(null);

    const incoming = Array.from(fileList).filter((f) =>
      f.name.toLowerCase().endsWith(".mcstructure")
    );
    if (incoming.length === 0) {
      setErrorMessage("Please select one or more .mcstructure files.");
      return;
    }

    setStructures((prev) => {
      const usedSlugs = new Set(prev.map((s) => s.slug));
      const nextEntries: StructureEntry[] = incoming.map((file) => ({
        id: crypto.randomUUID(),
        file,
        slug: toValidSlug(file.name, usedSlugs),
        displayName: toDisplayName(file.name),
      }));
      return [...prev, ...nextEntries];
    });
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    addFiles(e.dataTransfer.files);
  };

  const updateDisplayName = (id: string, displayName: string) => {
    setStructures((prev) =>
      prev.map((item) => (item.id === id ? { ...item, displayName } : item))
    );
  };

  const updateStructureIcon = (id: string, file: File | null) => {
    if (!file) return;
    const previewUrl = URL.createObjectURL(file);
    setStructures((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        if (item.iconPreviewUrl) URL.revokeObjectURL(item.iconPreviewUrl);
        return { ...item, iconFile: file, iconPreviewUrl: previewUrl };
      })
    );
  };

  const removeStructure = (id: string) => {
    setStructures((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.iconPreviewUrl) URL.revokeObjectURL(target.iconPreviewUrl);
      return prev.filter((item) => item.id !== id);
    });
  };

  const clearAllStructures = () => {
    structures.forEach((item) => {
      if (item.iconPreviewUrl) URL.revokeObjectURL(item.iconPreviewUrl);
    });
    setStructures([]);
  };

  const handlePackIconChange = (file: File | null) => {
    if (!file) return;
    if (packIconPreview) URL.revokeObjectURL(packIconPreview);
    setPackIconFile(file);
    setPackIconPreview(URL.createObjectURL(file));
  };

  const handleBuild = async () => {
    if (structures.length === 0) {
      setErrorMessage("Upload at least one .mcstructure file before building.");
      return;
    }

    setIsBuilding(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const [blueprintRes, undoRes] = await Promise.all([
        fetch("/assets/aln_struct_blueprint.png"),
        fetch("/assets/aln_struct_undo.png"),
      ]);

      if (!blueprintRes.ok || !undoRes.ok) {
        throw new Error("Failed to load default addon icon assets.");
      }

      const [defaultBlueprintPng, defaultUndoPng] = await Promise.all([
        blueprintRes.arrayBuffer(),
        undoRes.arrayBuffer(),
      ]);

      const ns = generateDevNamespace();
      const blob = await generateMcaddon({
        packName,
        author,
        description,
        namespace: ns,
        expansionMode,
        consumeInSurvival,
        includeEntities,
        stripStructureBlocks,
        packIconFile,
        structures,
        defaultBlueprintPng,
        defaultUndoPng,
      });

      const safeFileName =
        (packName.trim() || "CustomStructurePlacer")
          .replace(/[^a-zA-Z0-9_-]+/g, "_")
          .replace(/^_+|_+$/g, "") || "CustomStructurePlacer";

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${safeFileName}.mcaddon`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      setStatusMessage(
        `Built ${safeFileName}.mcaddon (namespace: ${ns}, ${
          expansionMode ? "Expansion — requires ALN:StructurePlacer" : "Standalone"
        }) with ${structures.length} structure item${structures.length === 1 ? "" : "s"}!`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to generate .mcaddon."
      );
    } finally {
      setIsBuilding(false);
    }
  };

  return (
    <main className="min-h-screen px-4 py-8 text-slate-100">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Blocky Minecraft Header */}
        <header className="mc-panel p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 bg-[#3c8527] border-2 border-[#12240d] px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-white">
                  <Hammer className="h-3.5 w-3.5" />
                  Bedrock .mcaddon Builder
                </span>
                <span className="mc-btn-stone px-2.5 py-1 text-xs font-bold text-[#7dd3fc]">
                  by ALNStudios
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white uppercase">
                MC Structure Placer Builder
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-2xl">
                Upload multiple <code className="text-[#5eead4]">.mcstructure</code> files
                and instantly download a ready-to-play Minecraft Bedrock{" "}
                <code className="text-[#5eead4]">.mcaddon</code>. Export{" "}
                <code className="text-[#5eead4]">.mcstructure</code> files from a Bedrock
                Structure Block or download community builds.
              </p>
              <p className="text-[11px] text-amber-300">
                Disclaimer: Always back up your world before placing large structures.
                Unofficial community tool by ALNStudios — not affiliated with Mojang or
                Microsoft.
              </p>
            </div>

            <div className="flex flex-col gap-2 text-xs shrink-0">
              <span className="mc-inset inline-flex items-center gap-2 px-3 py-1.5 text-sky-300">
                <Compass className="h-4 w-4 shrink-0" /> Auto N/E/S/W Rotation
              </span>
              <span className="mc-inset inline-flex items-center gap-2 px-3 py-1.5 text-emerald-300">
                <Box className="h-4 w-4 shrink-0" /> Sneak Box Preview
              </span>
              <span className="mc-inset inline-flex items-center gap-2 px-3 py-1.5 text-rose-300">
                <RotateCcw className="h-4 w-4 shrink-0" /> Built-in Undo Tool
              </span>
            </div>
          </div>
        </header>

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Left column: Pack Settings */}
          <section className="mc-panel space-y-4 p-5">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#6cc349] border-b-2 border-[#16181c] pb-2">
              1. Addon Settings
            </h2>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-300 mb-1">
                  Pack Name
                </label>
                <input
                  type="text"
                  value={packName}
                  onChange={(e) => setPackName(e.target.value)}
                  className="mc-inset w-full px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-[#6cc349]"
                  placeholder="My Structure Pack"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-300 mb-1">
                  Author
                </label>
                <input
                  type="text"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  className="mc-inset w-full px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-[#6cc349]"
                  placeholder="ALNStudios"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-300 mb-1">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="mc-inset w-full px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-[#6cc349]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-300 mb-1.5">
                  Pack Icon (optional PNG)
                </label>
                <label className="mc-inset flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:brightness-110 transition">
                  <img
                    src={packIconPreview ?? "/assets/aln_struct_blueprint.png"}
                    alt="Pack icon"
                    className="mc-pixel h-9 w-9 bg-slate-900 object-contain"
                  />
                  <span className="text-xs text-slate-300 truncate">
                    {packIconFile ? packIconFile.name : "Default blueprint icon"}
                  </span>
                  <input
                    type="file"
                    accept="image/png"
                    className="hidden"
                    onChange={(e) => handlePackIconChange(e.target.files?.[0] ?? null)}
                  />
                </label>
              </div>

              <div className="space-y-2 pt-3 border-t-2 border-[#16181c]">
                <label className="flex items-center justify-between text-xs text-amber-300 font-bold cursor-pointer">
                  <span>Expansion Pack (Requires CurseForge Core)</span>
                  <input
                    type="checkbox"
                    checked={expansionMode}
                    onChange={(e) => setExpansionMode(e.target.checked)}
                    className="h-4 w-4 accent-[#6cc349]"
                  />
                </label>
                <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
                  <span>Consume item in Survival</span>
                  <input
                    type="checkbox"
                    checked={consumeInSurvival}
                    onChange={(e) => setConsumeInSurvival(e.target.checked)}
                    className="h-4 w-4 accent-[#6cc349]"
                  />
                </label>
                <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
                  <span>Include entities</span>
                  <input
                    type="checkbox"
                    checked={includeEntities}
                    onChange={(e) => setIncludeEntities(e.target.checked)}
                    className="h-4 w-4 accent-[#6cc349]"
                  />
                </label>
                <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
                  <span>Auto-remove Structure Blocks</span>
                  <input
                    type="checkbox"
                    checked={stripStructureBlocks}
                    onChange={(e) => setStripStructureBlocks(e.target.checked)}
                    className="h-4 w-4 accent-[#6cc349]"
                  />
                </label>
              </div>
            </div>
          </section>

          {/* Right 2 columns: Upload & Structure List */}
          <section className="lg:col-span-2 space-y-5">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`mc-panel flex cursor-pointer flex-col items-center justify-center p-8 text-center transition ${
                isDragging ? "ring-2 ring-[#6cc349] bg-[#2e382b]" : "hover:brightness-110"
              }`}
            >
              <Upload className="h-9 w-9 text-[#6cc349] mb-3" />
              <p className="text-sm font-bold text-white">
                Drop <code className="text-[#5eead4]">.mcstructure</code> files here, or
                click to browse
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Each file becomes an inventory item with auto N/E/S/W facing rotation
              </p>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".mcstructure"
                className="hidden"
                onChange={(e) => addFiles(e.target.files)}
              />
            </div>

            <div className="mc-panel p-5 space-y-4">
              <div className="flex items-center justify-between border-b-2 border-[#16181c] pb-2">
                <h2 className="text-sm font-bold uppercase tracking-wider text-[#6cc349]">
                  2. Structures ({structures.length})
                </h2>
                {structures.length > 0 && (
                  <button
                    type="button"
                    onClick={clearAllStructures}
                    className="mc-btn-stone px-2.5 py-1 text-[11px] font-bold hover:text-rose-300"
                  >
                    Clear All
                  </button>
                )}
              </div>

              {structures.length === 0 ? (
                <p className="mc-inset py-6 text-center text-xs text-slate-400">
                  No structures added yet. Upload one or more{" "}
                  <code className="text-[#5eead4]">.mcstructure</code> files above.
                </p>
              ) : (
                <ul className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
                  {structures.map((entry) => (
                    <li
                      key={entry.id}
                      className="mc-inset flex flex-col gap-3 p-3 sm:flex-row sm:items-center"
                    >
                      <label
                        title="Upload custom icon (auto-converted to 16x16 PNG)"
                        className="mc-btn-stone relative flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center overflow-hidden"
                      >
                        <img
                          src={
                            entry.iconPreviewUrl ?? "/assets/aln_struct_blueprint.png"
                          }
                          alt={entry.displayName}
                          className="mc-pixel h-9 w-9 object-contain"
                        />
                        <span className="sr-only">Upload PNG icon</span>
                        <ImagePlus className="absolute bottom-0.5 right-0.5 h-3 w-3 text-[#6cc349]" />
                        <input
                          type="file"
                          accept="image/png"
                          className="hidden"
                          onChange={(e) =>
                            updateStructureIcon(entry.id, e.target.files?.[0] ?? null)
                          }
                        />
                      </label>

                      <div className="flex-1 min-w-0 space-y-1">
                        <input
                          type="text"
                          value={entry.displayName}
                          onChange={(e) => updateDisplayName(entry.id, e.target.value)}
                          className="w-full border border-[#0b0c0e] bg-[#22252b] px-2.5 py-1 text-sm font-bold text-white focus:outline-none focus:ring-1 focus:ring-[#6cc349]"
                          placeholder="Item display name"
                        />
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                          <span className="truncate">{entry.file.name}</span>
                          <span>•</span>
                          <code className="text-[#5eead4]">&lt;ns&gt;:{entry.slug}</code>
                          <span>•</span>
                          <span>{(entry.file.size / 1024).toFixed(1)} KB</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeStructure(entry.id)}
                        className="mc-btn-stone self-end sm:self-center p-2 text-slate-300 hover:text-rose-400"
                        title="Remove structure"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {errorMessage && (
                <div className="border-2 border-rose-700 bg-rose-950/70 px-3 py-2 text-xs text-rose-200">
                  {errorMessage}
                </div>
              )}

              {statusMessage && (
                <div className="flex items-center gap-2 border-2 border-emerald-700 bg-emerald-950/70 px-3 py-2 text-xs text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{statusMessage}</span>
                </div>
              )}

              <button
                type="button"
                disabled={isBuilding || structures.length === 0}
                onClick={handleBuild}
                className="mc-btn-green flex w-full items-center justify-center gap-2 px-4 py-3 text-sm font-extrabold uppercase tracking-wider disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Download className="h-4 w-4" />
                {isBuilding
                  ? "Building .mcaddon..."
                  : "Build & Download .mcaddon"}
              </button>
            </div>
          </section>
        </div>

        <footer className="text-center text-xs text-slate-500 pt-2">
          MC Structure Placer Builder • Made <span className="text-slate-300 font-bold">by ALNStudios</span>
        </footer>
      </div>
    </main>
  );
}
