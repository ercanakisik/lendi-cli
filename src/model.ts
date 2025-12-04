import { ANSWER_PROMPT, QUESTION_PROMPT } from "./prompts";
import chalk from "chalk";
import { Document } from "langchain/document";
import tiktoken from "tiktoken-node";

export const LANG_MODEL = "gpt-4-0613";
export const EMBED_MODEL = "text-embedding-ada-002";

const enc = tiktoken.encodingForModel(LANG_MODEL);

const ANSWER_TEMPLATE = ANSWER_PROMPT.template;
const CONDENSE_TEMPLATE = QUESTION_PROMPT.template;

const MAX_QUESTION = 256;
const MAX_TOKENS = 1024 * 7;

const MAX_ANSWER = MAX_TOKENS - enc.encode(ANSWER_TEMPLATE).length;
const MAX_CONDENSE = MAX_TOKENS - enc.encode(CONDENSE_TEMPLATE).length;

export const checkQuestion = (question: string) => {
  const tokens = enc.encode(question);

  if (tokens.length > MAX_QUESTION) {
    throw new Error(`The question "${question}" is too long.`);
  }
};

export const combineDocuments = (
  docs: [Document, number][],
  separator = "\n\n"
) => {
  let min = 1;

  for (let i = 0; i < docs.length; i++) {
    if (docs[i][1] < min) {
      min = docs[i][1];
    }
  }

  docs = docs.sort((a, b) =>
    a[0].metadata.page < b[0].metadata.page
      ? -1
      : a[0].metadata.page > b[0].metadata.page
      ? 1
      : 0
  );

  const serializedDocs = [];

  const max = min + 0.02;

  let selected = 0;

  for (let i = 0; i < docs.length; i++) {
    if (docs[i][1] < max) {
      serializedDocs.push(docs[i][0].pageContent);
      selected++;
    }
  }

  console.log(
    chalk.dim("%d of %d pages selected with distance %s - %s\n"),
    selected,
    docs.length,
    min.toFixed(4),
    max.toFixed(4)
  );

  let text = serializedDocs.join(separator);

  const tokens = enc.encode(text);

  if (tokens.length > MAX_ANSWER) {
    text = enc.decode(tokens.slice(0, MAX_ANSWER));
  }

  return text;
};

export const formatChatHistory = (chatHistory: [string, string][]) => {
  const formattedDialogueTurns = [];

  let tokens = 0;

  for (let i = chatHistory.length - 1; i >= 0; i--) {
    const turn = `Human: ${chatHistory[i][0]}\nAssistant: ${chatHistory[i][1]}`;
    const count = tokens + enc.encode(turn).length;

    if (count > MAX_CONDENSE) {
      break;
    }

    tokens = count;

    formattedDialogueTurns.unshift(turn);
  }

  return formattedDialogueTurns.join("\n");
};

export const countTokens = (text: string) => {
  return enc.encode(text).length;
};
