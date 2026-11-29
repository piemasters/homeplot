export const metadata = { title: 'E7 test', robots: { index: false, follow: false } };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: 'sans-serif', margin: 16 }}>{children}</body>
    </html>
  );
}
