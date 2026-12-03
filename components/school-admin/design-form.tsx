"use client";

import { ChevronDown, ImageUp, Layers3 } from "lucide-react";
import Image from "next/image";
import { useActionState, useEffect, useRef, useState, type PointerEvent } from "react";
import { saveCardDesign } from "@/app/admin/[slug]/actions";
import { ActionFeedback } from "@/components/action-feedback";
import { CARD_HEIGHT, CARD_WIDTH, type CardLayout } from "@/lib/card-layout";

const fieldLabels = { photo: "Photo", name: "Student name", registration: "Registration number", signature: "Signature", department: "Department" } as const;
const fieldNames = Object.keys(fieldLabels) as (keyof CardLayout)[];
const dimensions = { x: "Left", y: "Top", width: "Width", height: "Height" } as const;
const properties = Object.keys(dimensions) as (keyof CardLayout["photo"])[];
type ActiveDrag = { field: keyof CardLayout; pointer: number; offsetX: number; offsetY: number };

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function CardDesignForm({ slug, templateId, initial, artworkUrl }: {
  slug: string; templateId: string; initial: CardLayout; artworkUrl?: string;
}) {
  const [layout, setLayout] = useState(initial);
  const [selected, setSelected] = useState<keyof CardLayout>("photo");
  const [artwork, setArtwork] = useState<{ file: File; url: string }>();
  const [fileError, setFileError] = useState("");
  const [sampleStale, setSampleStale] = useState(false);
  const canvas = useRef<HTMLDivElement>(null);
  const drag = useRef<ActiveDrag | null>(null);
  const [state, submit, pending] = useActionState(saveCardDesign.bind(null, slug), {});

  useEffect(() => () => { if (artwork) URL.revokeObjectURL(artwork.url); }, [artwork]);

  function move(field: keyof CardLayout, x: number, y: number) {
    setLayout((current) => {
      const box = current[field];
      return { ...current, [field]: { ...box, x: clamp(x, 0, CARD_WIDTH - box.width), y: clamp(y, 0, CARD_HEIGHT - box.height) } };
    });
    setSampleStale(true);
  }

  function pointerPosition(event: PointerEvent<HTMLButtonElement>) {
    const area = canvas.current?.getBoundingClientRect();
    if (!area || !area.width || !area.height) return null;
    return { x: (event.clientX - area.left) * CARD_WIDTH / area.width, y: (event.clientY - area.top) * CARD_HEIGHT / area.height };
  }

  function startDrag(event: PointerEvent<HTMLButtonElement>, field: keyof CardLayout) {
    const point = pointerPosition(event);
    if (!point || event.button !== 0) return;
    setSelected(field);
    drag.current = { field, pointer: event.pointerId, offsetX: point.x - layout[field].x, offsetY: point.y - layout[field].y };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function dragField(event: PointerEvent<HTMLButtonElement>) {
    const active = drag.current;
    const point = pointerPosition(event);
    if (!active || active.pointer !== event.pointerId || !point) return;
    move(active.field, point.x - active.offsetX, point.y - active.offsetY);
  }

  const box = layout[selected];
  const limits = { x: CARD_WIDTH - box.width, y: CARD_HEIGHT - box.height, width: CARD_WIDTH - box.x, height: CARD_HEIGHT - box.y };
  const source = artwork?.url ?? artworkUrl;

  return (
    <form className="design-form" onReset={(event) => event.preventDefault()} action={(data) => {
      if (artwork) data.set("artwork", artwork.file);
      setSampleStale(false);
      submit(data);
    }}>
      <input type="hidden" name="base" value={templateId} />
      <input type="hidden" name="layout" value={JSON.stringify(layout)} />
      <fieldset className="workspace-grid admin-design-grid" disabled={pending}>
        <section className="panel form-panel">
          <h2>Card layout</h2>
          <p>Drag a field to position it, or use the controls for exact placement.</p>
          <div className="design-canvas" ref={canvas}>
            {source && <Image src={source} alt="School card artwork" unoptimized fill />}
            {fieldNames.map((field) => {
              const placement = layout[field];
              return (
                <button key={field} type="button" className="design-field" aria-label={`Select ${fieldLabels[field]}`} aria-pressed={selected === field}
                  style={{ left: `${placement.x / CARD_WIDTH * 100}%`, top: `${placement.y / CARD_HEIGHT * 100}%`, width: `${placement.width / CARD_WIDTH * 100}%`, height: `${placement.height / CARD_HEIGHT * 100}%` }}
                  onFocus={() => setSelected(field)}
                  onPointerDown={(event) => startDrag(event, field)}
                  onPointerMove={dragField}
                  onLostPointerCapture={() => { drag.current = null; }}>
                  {fieldLabels[field]}
                </button>
              );
            })}
          </div>
        </section>

        <section className="panel form-panel design-options">
          <h2>Artwork and placement</h2>
          <label className="field"><span>Card artwork</span>
            <input type="file" accept="image/png,image/jpeg" onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              if (file.size > 4 * 1024 * 1024 || !["image/png", "image/jpeg"].includes(file.type)) {
                event.target.value = "";
                setFileError("Choose a JPEG or PNG image up to 4 MB.");
                return;
              }
              setArtwork({ file, url: URL.createObjectURL(file) });
              setFileError("");
              setSampleStale(true);
            }} />
            <small>{artwork?.file.name ?? "JPEG or PNG up to 4 MB. A 1011 × 638 image fits without scaling."}</small>
          </label>
          {fileError && <p className="inline-error" role="alert">{fileError}</p>}
          <div className="field">
            <label htmlFor="design-field-select">Field</label>
            <span className="select-wrap">
              <select id="design-field-select" value={selected} onChange={(event) => setSelected(event.target.value as keyof CardLayout)}>
                {fieldNames.map((field) => <option key={field} value={field}>{fieldLabels[field]}</option>)}
              </select><ChevronDown size={18} aria-hidden />
            </span>
          </div>
          <div className="design-dimensions">
            {properties.map((property) => {
              const minimum = property === "width" || property === "height" ? 1 : 0;
              return (
                <label className="field" key={property}>
                  <span>{dimensions[property]} (px)</span>
                  <input type="number" min={minimum} max={limits[property]} value={box[property]}
                    onChange={(event) => {
                      const value = event.target.valueAsNumber;
                      if (!Number.isFinite(value)) return;
                      setLayout({ ...layout, [selected]: { ...box, [property]: clamp(value, minimum, limits[property]) } });
                      setSampleStale(true);
                    }} />
                </label>
              );
            })}
          </div>
        </section>
      </fieldset>

      <ActionFeedback error={state.error} />
      <div className="form-actions">
        <button className="button button-outline" type="submit" name="intent" value="preview" disabled={pending}><ImageUp size={17} aria-hidden />Render sample</button>
        <button className="button button-primary" type="submit" name="intent" value="publish" disabled={pending}><Layers3 size={17} aria-hidden />Publish design</button>
      </div>
      {pending && <p className="notice" role="status">Processing the card design…</p>}
      {state.preview && (
        <section className="panel form-panel rendered-sample">
          <h2>Rendered sample</h2>
          <p>{sampleStale ? "This sample is from before your latest changes. Render again to see the updated PNG." : "The same renderer generates the print-ready PNG."}</p>
          <Image className="card-preview" unoptimized width={CARD_WIDTH} height={CARD_HEIGHT} src={`data:image/png;base64,${state.preview}`} alt="Rendered sample student card" />
        </section>
      )}
    </form>
  );
}
