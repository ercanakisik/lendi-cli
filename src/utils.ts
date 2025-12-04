import { PathLike } from "fs";
import fs from "fs/promises";
import readline from "readline";

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

export const input = (question: string) =>
  new Promise<string>((resolve) => rl.question(question, resolve));

export type ConversationalRetrievalQAChainInput = {
  question: string;
  chat_history: [string, string][];
};

export const fileExists = async (path: PathLike) =>
  !!(await fs.stat(path).catch((e) => false));
