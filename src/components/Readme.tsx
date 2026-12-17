import { readFile } from "node:fs/promises";
import path from "node:path";
import Markdown from "react-markdown";

export default async function Readme() {
  const source = await readFile(path.join(process.cwd(), "README.md"), "utf8");
  return (
    <footer className="readme">
      <details>
        <summary>Readme</summary>
        <article>
          <Markdown
            skipHtml
            components={{
              h1: ({ children }) => <h2>{children}</h2>,
              h2: ({ children }) => <h3>{children}</h3>,
              a: ({ href, children }) => (
                <a href={href} target="_blank" rel="noopener noreferrer">
                  {children}
                </a>
              ),
            }}
          >
            {source}
          </Markdown>
        </article>
      </details>
    </footer>
  );
}
