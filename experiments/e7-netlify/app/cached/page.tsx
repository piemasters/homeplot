// A statically cached page rebuilt at most every 30 seconds.
export const revalidate = 30;
export default function Cached() {
  return <p id="at">{Date.now()}</p>;
}
