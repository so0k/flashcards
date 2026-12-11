import { Link } from "react-router";

export function NotFoundPage() {
  return (
    <section className="mt-8 text-center">
      <h1 className="text-xl font-bold">Page not found</h1>
      <Link to="/" className="mt-4 inline-block text-sky-700 underline">
        Back to the decks
      </Link>
    </section>
  );
}
