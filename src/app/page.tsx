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
  Sparkles,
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
  const [consumeInSurvival, setConsumeInSurvival] = useState(true);
  const [includeEntities, setIncludeEntities] = useState(true);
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
      prev.map((item) =>
        item.id === id ? { ...item, iconFile: file, iconPreviewUrl: previewUrl } : item
      )
    );
  };

  const removeStructure = (id: string) => {
    setStructures((prev) => prev.filter((item) => item.id !== id));
  };

  const handlePackIconChange = (file: File | null) => {
    if (!file) return;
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
        consumeInSurvival,
        includeEntities,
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
        `Built ${safeFileName}.mcaddon (namespace: ${ns}) with ${structures.length} structure item${
          structures.length === 1 ? "" : "s"
        } + Undo tool!`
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
    <main className="min-h-screen bg-slate-950 text-slate-100 px-4 py-10">
      <div className="mx-auto max-w-5xl space-y-8">
        {/* Header */}
        <header className="flex flex-col gap-3 border-b border-slate-800 pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 text-xs font-medium text-sky-300 mb-3">
              <Sparkles className="h-3.5 w-3.5" />
              Instant Bedrock .mcaddon Builder
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-white">
              MC Structure Placer Builder
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Upload multiple <code className="text-sky-300">.mcstructure</code> files and
              instantly download a ready-to-play Minecraft Bedrock{" "}
              <code className="text-sky-300">.mcaddon</code>. Export{" "}
              <code className="text-sky-300">.mcstructure</code> files from a Bedrock
              Structure Block or download them from community builders.
            </p>
            <p className="mt-2 text-xs text-amber-300/90">
              Disclaimer: Always back up your world before placing large structures.
              Unofficial community tool — not affiliated with Mojang or Microsoft.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 border border-slate-800 px-3 py-1.5">
              <Compass className="h-3.5 w-3.5 text-sky-400" /> Auto N/E/S/W Rotation
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 border border-slate-800 px-3 py-1.5">
              <Box className="h-3.5 w-3.5 text-emerald-400" /> Sneak Box Preview
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 border border-slate-800 px-3 py-1.5">
              <RotateCcw className="h-3.5 w-3.5 text-rose-400" /> Built-in Undo Tool
            </span>
          </div>
        </header>

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Left column: Pack Settings */}
          <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
            <h2 className="text-base font-semibold text-white">1. Addon Settings</h2>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Pack Name
                </label>
                <input
                  type="text"
                  value={packName}
                  onChange={(e) => setPackName(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-sky-500 focus:outline-none"
                  placeholder="My Structure Pack"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Author
                </label>
                <input
                  type="text"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-sky-500 focus:outline-none"
                  placeholder="ALNStudios"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-sky-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  Pack Icon (optional PNG)
                </label>
                <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-slate-700 bg-slate-950/70 px-3 py-2.5 hover:border-sky-500/60 transition">
                  <img
                    src={packIconPreview ?? "/assets/aln_struct_blueprint.png"}
                    alt="Pack icon"
                    className="h-9 w-9 rounded bg-slate-900 object-contain image-pixelated"
                  />
                  <span className="text-xs text-slate-300 truncate">
                    {packIconFile ? packIconFile.name : "Using default blueprint icon"}
                  </span>
                  <input
                    type="file"
                    accept="image/png"
                    className="hidden"
                    onChange={(e) => handlePackIconChange(e.target.files?.[0] ?? null)}
                  />
                </label>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-800">
                <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                  <span>Consume item in Survival</span>
                  <input
                    type="checkbox"
                    checked={consumeInSurvival}
                    onChange={(e) => setConsumeInSurvival(e.target.checked)}
                    className="h-4 w-4 accent-sky-500"
                  />
                </label>
                <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                  <span>Include entities in structures</span>
                  <input
                    type="checkbox"
                    checked={includeEntities}
                    onChange={(e) => setIncludeEntities(e.target.checked)}
                    className="h-4 w-4 accent-sky-500"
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
              className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition ${
                isDragging
                  ? "border-sky-400 bg-sky-500/10"
                  : "border-slate-700 bg-slate-900/40 hover:border-sky-500/60 hover:bg-slate-900/70"
              }`}
            >
              <Upload className="h-9 w-9 text-sky-400 mb-3" />
              <p className="text-sm font-medium text-white">
                Drop your <code className="text-sky-300">.mcstructure</code> files here, or
                click to browse
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Each file becomes a placeable inventory item rotated to your N/E/S/W facing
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

            {/* Uploaded list */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-white">
                  2. Structures ({structures.length})
                </h2>
                {structures.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setStructures([])}
                    className="text-xs text-slate-400 hover:text-rose-400 transition"
                  >
                    Clear all
                  </button>
                )}
              </div>

              {structures.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  No structures added yet. Upload one or more <code>.mcstructure</code>{" "}
                  files above.
                </p>
              ) : (
                <ul className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
                  {structures.map((entry) => (
                    <li
                      key={entry.id}
                      className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-950/80 p-3 sm:flex-row sm:items-center"
                    >
                      <label
                        title="Upload custom 16x16/32x32 PNG icon"
                        className="relative flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-700 bg-slate-900 hover:border-sky-500 transition overflow-hidden"
                      >
                        <img
                          src={
                            entry.iconPreviewUrl ?? "/assets/aln_struct_blueprint.png"
                          }
                          alt={entry.displayName}
                          className="h-9 w-9 object-contain"
                        />
                        <span className="sr-only">Upload PNG icon</span>
                        <ImagePlus className="absolute bottom-0.5 right-0.5 h-3 w-3 text-sky-400" />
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
                          className="w-full rounded-md border border-slate-800 bg-slate-900 px-2.5 py-1 text-sm font-medium text-white focus:border-sky-500 focus:outline-none"
                          placeholder="Item display name"
                        />
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                          <span className="truncate">{entry.file.name}</span>
                          <span>•</span>
                          <code className="text-sky-400">&lt;ns&gt;:{entry.slug}</code>
                          <span>•</span>
                          <span>{(entry.file.size / 1024).toFixed(1)} KB</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeStructure(entry.id)}
                        className="self-end sm:self-center rounded-lg p-2 text-slate-400 hover:bg-rose-500/10 hover:text-rose-400 transition"
                        title="Remove structure"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {errorMessage && (
                <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                  {errorMessage}
                </div>
              )}

              {statusMessage && (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{statusMessage}</span>
                </div>
              )}

              <button
                type="button"
                disabled={isBuilding || structures.length === 0}
                onClick={handleBuild}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-3 text-sm font-semibold text-slate-950 hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50 transition"
              >
                <Download className="h-4 w-4" />
                {isBuilding
                  ? "Building .mcaddon..."
                  : "Build & Download .mcaddon"}
              </button>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
