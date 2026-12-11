import { config } from "../../lib/config.ts";
import { decks } from "../../lib/decks.ts";

const a = "text-sky-700 underline dark:text-sky-300";

export function AboutPage() {
  return (
    <article aria-labelledby="about-title" className="space-y-4 leading-relaxed">
      <h1 id="about-title" className="mt-4 text-2xl font-bold">
        About
      </h1>
      <p>
        Flashcards is a free, open-source study companion for cloud courses. Each card is short and
        points to the course section where the full explanation lives: the goal is to get you to
        take the full courses on AWS Skill Builder, not to replace them.
      </p>
      <p>
        <strong>Not affiliated with AWS.</strong> This is an independent community project. Course
        titles are used only to link to the public course pages.
      </p>

      <h2 className="text-lg font-semibold">Content is dated and best effort</h2>
      <p>
        Cards are written in our own words and checked against the sources on the date shown on each
        deck. Services change fast, so some cards may be out of date. For what changed since, see
        the further reading of each deck:
      </p>
      <ul className="list-disc pl-5">
        {decks.map((d) => (
          <li key={d.id}>
            {d.title}: content as of {d.contentAsOf}
            {d.further?.length ? (
              <ul className="list-[circle] pl-5 text-sm">
                {d.further.map((l) => (
                  <li key={l.url}>
                    <a className={a} href={l.url} target="_blank" rel="noopener noreferrer">
                      {l.title}
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ul>
      <p>
        Found a mistake or something that changed?{" "}
        <a className={a} href={config.repoUrl}>
          Pull requests are welcome on GitHub
        </a>
        .
      </p>

      <h2 className="text-lg font-semibold">Licences</h2>
      <p>
        Code: Apache License 2.0. Cards (the <code>decks/</code> folder): Creative Commons
        Attribution 4.0 (CC BY 4.0).
      </p>

      <h2 className="text-lg font-semibold">Privacy</h2>
      <ul className="list-disc pl-5">
        <li>
          Without signing in, everything stays in this browser (IndexedDB): your answers and the
          schedule derived from them. Nothing is sent anywhere.
        </li>
        <li>
          Signing in with Google is optional and only used to sync. The sync server stores your
          Google account id (an opaque number, not your email or name) and your review events (card
          id, rating, right or wrong, the choice you picked, time and duration).
        </li>
        <li>
          Signing out keeps your progress on this device. “Sign out everywhere” ends the sessions on
          all your devices, and “Delete my synced data” erases the server copy.
        </li>
        <li>No ads, no analytics, no tracking cookies.</li>
      </ul>
    </article>
  );
}
