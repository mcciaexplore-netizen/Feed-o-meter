/** Questions in the terminal. A hidden question shows * instead of the letters (for passwords). */
import readline from "node:readline";

export function ask(question: string, { hidden = false, fallback = "" } = {}): Promise<string> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      // let the question itself through, and show a * for every key typed after it
      (rl as unknown as { _writeToOutput: (s: string) => void })._writeToOutput = (s: string) => {
        if (s.startsWith(question)) process.stdout.write(s);
        else if (s === "\r\n" || s === "\n") process.stdout.write(s);
        else process.stdout.write("*".repeat(s.length));
      };
    }
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim() === "" ? fallback : hidden ? answer : answer.trim());
    });
  });
}

/** Ask for a password twice, until both match and it is long enough. */
export async function askNewPassword(min: number): Promise<string> {
  for (;;) {
    const a = await ask(`  Password (${min} characters or more): `, { hidden: true });
    if (a.length < min) {
      console.log(`  That is too short. Use ${min} characters or more.\n`);
      continue;
    }
    const b = await ask("  Type it again: ", { hidden: true });
    if (a === b) return a;
    console.log("  The two did not match. Try again.\n");
  }
}
