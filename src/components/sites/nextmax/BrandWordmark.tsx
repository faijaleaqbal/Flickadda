/**
 * Text wordmark: "Movie" in the primary ink colour and "Dekho" in the accent
 * colour. The two spans stay adjacent text so assistive tech reads one word.
 */
export function BrandWordmark({ className }: { className?: string }) {
  return (
    <span className={className ? `brand-wordmark ${className}` : 'brand-wordmark'}>
      Movie<span className="brand-wordmark-accent">Dekho</span>
    </span>
  );
}
