export default function Home() {
  return (
    <main>
      <h1>E7: Next.js hosting test</h1>
      <ul>
        {['/api/now', '/api/cached', '/api/cdn', '/cached', '/map'].map((path) => (
          <li key={path}><a href={path}>{path}</a></li>
        ))}
      </ul>
    </main>
  );
}
