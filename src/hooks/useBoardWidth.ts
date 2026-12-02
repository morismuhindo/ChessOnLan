import { useEffect, useState } from 'react';

const MIN_WIDTH = 240;

const measure = (maxWidth: number, gutter: number) =>
  Math.max(MIN_WIDTH, Math.min(maxWidth, window.innerWidth - gutter));

export function useBoardWidth(maxWidth = 400, gutter = 140) {
  const [width, setWidth] = useState(() => measure(maxWidth, gutter));

  useEffect(() => {
    const onResize = () => setWidth(measure(maxWidth, gutter));
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [maxWidth, gutter]);

  return width;
}
