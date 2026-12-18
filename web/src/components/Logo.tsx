import { useEffect, useRef } from 'react';
import { logoMark } from '../../../public/logo.js';

// Last Chance logo (revolver cylinder). Reuses the drawing from public/logo.js.
export function Logo({ size = 40 }: { size?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => { ref.current?.replaceChildren(logoMark('rail-logo')); }, []);
  return <span ref={ref} className="block [&_.rail-logo]:h-full [&_.rail-logo]:w-full" style={{ width: size, height: size }} />;
}
