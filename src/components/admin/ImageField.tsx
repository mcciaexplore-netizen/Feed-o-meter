"use client";

import { useId, useRef, useState } from "react";
import { mediaApi } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { errorMessage } from "./common";

const ACCEPT = "image/jpeg,image/png,image/webp,image/gif,image/svg+xml";
const MAX_BYTES = 5 * 1024 * 1024;

/** Image picker: upload (max 5 MB), paste a URL, preview, remove. */
export function ImageField({
  label,
  value,
  onChange,
  hint,
  previewClassName = "h-20 w-32",
}: {
  label: string;
  value: string | null;
  onChange(url: string | null): void;
  hint?: string;
  previewClassName?: string;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [urlMode, setUrlMode] = useState(false);
  const [url, setUrl] = useState("");

  async function onFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (!ACCEPT.split(",").includes(file.type)) return setError("Use a JPG, PNG, WEBP, GIF or SVG image.");
    if (file.size > MAX_BYTES) return setError("The image is larger than 5 MB.");
    setBusy(true);
    try {
      const asset = await mediaApi.upload(file);
      onChange(asset.url);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="space-y-1.5">
      <p id={`${id}-label`} className="text-sm font-medium text-ink-800">
        {label}
      </p>
      <div className="flex items-start gap-3">
        <div
          className={`${previewClassName} grid shrink-0 place-items-center overflow-hidden rounded-lg bg-ink-100 ring-1 ring-ink-200`}
        >
          {value ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value} alt="" className="h-full w-full object-contain" />
          ) : (
            <span className="text-xs text-ink-400">No image</span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            ref={input}
            id={id}
            type="file"
            accept={ACCEPT}
            className="sr-only"
            aria-labelledby={`${id}-label`}
            onChange={(e) => void onFile(e.target.files?.[0])}
          />
          <Button size="sm" variant="secondary" loading={busy} onClick={() => input.current?.click()}>
            {value ? "Replace" : "Upload"}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setUrlMode((v) => !v)}>
            Use a link
          </Button>
          {value && (
            <Button size="sm" variant="ghost" onClick={() => onChange(null)}>
              Remove
            </Button>
          )}
        </div>
      </div>
      {urlMode && (
        <div className="flex gap-2">
          <input
            type="url"
            aria-label={`${label} link`}
            placeholder="https://…"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className="h-9 flex-1 rounded-lg px-3 text-sm ring-1 ring-ink-300 ring-inset focus:ring-2 focus:ring-green-600 focus:outline-none"
          />
          <Button
            size="sm"
            onClick={() => {
              if (/^https?:\/\/\S+$/.test(url.trim())) {
                onChange(url.trim());
                setUrlMode(false);
                setUrl("");
                setError(null);
              } else setError("Enter a full link starting with https://");
            }}
          >
            Use
          </Button>
        </div>
      )}
      {error ? (
        <p className="text-sm text-danger-700">{error}</p>
      ) : hint ? (
        <p className="text-sm text-ink-500">{hint}</p>
      ) : null}
    </div>
  );
}
