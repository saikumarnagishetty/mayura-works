"use client";

import { useEffect, useRef } from "react";

/** A scrolling list that opens at its newest entry and stays there when one arrives. */
export function ScrollEnd({ count, ...rest }: { count: number } & React.OlHTMLAttributes<HTMLOListElement>) {
  const ref = useRef<HTMLOListElement>(null);
  useEffect(() => { if (ref.current) ref.current.scrollTop = ref.current.scrollHeight; }, [count]);
  return <ol ref={ref} {...rest} />;
}
