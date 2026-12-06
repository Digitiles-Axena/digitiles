/** The real root layout (with <html>) is src/app/[locale]/layout.tsx; this passthrough lets app/not-found render. */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return children;
}
