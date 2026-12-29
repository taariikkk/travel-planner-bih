"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { photoLoader, photoThumbnail } from "../../lib/commons-image";

type Props = {
  src: string;
  alt: string;
  sizes: string;
  className?: string;
  /** The widest copy to load. A sharper screen gets no more than that, where a photo changes with every click. */
  widest?: number;
  preload?: boolean;
  /** "eager" for a photo that is seen as soon as it is on the page. */
  loading?: "eager";
  fetchPriority?: "high" | "low" | "auto";
  /** Called when the photo is there to be seen. */
  onReady?: () => void;
  /** Called once when neither the thumbnail nor the original can be loaded. */
  onUnavailable?: () => void;
};

/** 0: a sized copy (Commons thumbnail or Unsplash width), 1: the original as it is, 2: nothing loads. */
type Stage = 0 | 1 | 2;

/**
 * A destination photo that always fills its frame. A Commons thumbnail can fail (the original is narrower than
 * the requested step), so it falls back to the original and, when that fails too, renders nothing.
 */
export function DestinationPhoto({ src, alt, sizes, className, widest = Infinity, preload, loading, fetchPriority, onReady, onUnavailable }: Props) {
  const initial: Stage = photoThumbnail(src, 120) ? 0 : 1;
  const [state, setState] = useState<{ src: string; stage: Stage }>({ src, stage: initial });
  const stage = state.src === src ? state.stage : initial;
  const reported = useRef<string | null>(null);
  const onUnavailableRef = useRef(onUnavailable);

  useEffect(() => {
    onUnavailableRef.current = onUnavailable;
  }, [onUnavailable]);

  useEffect(() => {
    if (stage !== 2 || reported.current === src) return;
    reported.current = src;
    onUnavailableRef.current?.();
  }, [stage, src]);

  if (stage === 2) return null;
  const fail = () => setState({ src, stage: stage === 0 ? 1 : 2 });

  return stage === 0 ? (
    <Image key="thumbnail" src={src} alt={alt} fill sizes={sizes} className={className}
      loader={({ src: url, width }) => photoLoader({ src: url, width: Math.min(width, widest) })}
      preload={preload} loading={loading} fetchPriority={fetchPriority} onLoad={onReady} onError={fail} />
  ) : (
    <Image key="original" src={src} alt={alt} fill sizes={sizes} className={className} unoptimized
      preload={preload} loading={loading} fetchPriority={fetchPriority} onLoad={onReady} onError={fail} />
  );
}
