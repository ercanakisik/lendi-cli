import {
  LANG_MODEL,
  checkQuestion,
  combineDocuments,
  countTokens,
  formatChatHistory,
} from "./model";
import { ANSWER_PROMPT, QUESTION_PROMPT } from "./prompts";
import { PageSplitter } from "./splitters";
import {
  ConversationalRetrievalQAChainInput,
  fileExists,
  input,
} from "./utils";
import chalk from "chalk";
import "dotenv/config";
import fs from "fs/promises";
import { ChatOpenAI } from "langchain/chat_models/openai";
import { TextLoader } from "langchain/document_loaders/fs/text";
import { OpenAIEmbeddings } from "langchain/embeddings/openai";
import { StringOutputParser } from "langchain/schema/output_parser";
import { RunnableSequence } from "langchain/schema/runnable";
import { FaissStore } from "langchain/vectorstores/faiss";
import Path from "path";
import { fileURLToPath } from "url";

// 610 - 624
let tokensIn = 0;
let tokensOut = 0;

const pkgdir = fileURLToPath(new URL("..", import.meta.url));

const model = new ChatOpenAI({
  modelName: LANG_MODEL,
  temperature: 0,
});

const embeddings = new OpenAIEmbeddings({
  modelName: "text-embedding-ada-002",
});

async function chooseContext() {
  const files = await fs.readdir(Path.join(pkgdir, "data"));

  while (true) {
    console.log(chalk.blue("\nWelcome to Lendi!\n"));

    for (let i = 0; i < files.length; i++) {
      console.log("%d. %s", i + 1, chalk.green(Path.parse(files[i]).name));
    }

    const i = parseInt(await input(chalk.blue("\nChoose the context: "))) - 1;

    if (i >= 0 && i < files.length) {
      return files[i];
    }
  }
}

async function createVectorStore(report: string) {
  const context = Path.parse(report).name;
  const target = Path.join(pkgdir, "storage", context);

  let vectorStore: FaissStore;

  if (await fileExists(target)) {
    vectorStore = await FaissStore.load(target, embeddings);
  } else {
    const source = Path.join(pkgdir, "data", report);
    const loader = new TextLoader(source);
    const splitter = new PageSplitter();
    const docs = await loader.loadAndSplit(splitter);

    vectorStore = await FaissStore.fromDocuments(docs, embeddings);
    await vectorStore.save(target);
  }

  return vectorStore;
}

async function createChain() {
  const context = await chooseContext();
  const vectorStore = await createVectorStore(context);

  const questionChain = RunnableSequence.from([
    {
      question: (input: ConversationalRetrievalQAChainInput) => input.question,
      chat_history: (input: ConversationalRetrievalQAChainInput) =>
        formatChatHistory(input.chat_history),
    },
    QUESTION_PROMPT,
    (input) => {
      tokensIn += countTokens(input.value);
      return input;
    },
    model,
    new StringOutputParser(),
    (input) => {
      checkQuestion(input);
      tokensOut += countTokens(input);
      return input;
    },
  ]);

  const answerChain = RunnableSequence.from([
    async (input) => {
      const question = input as string;

      let k = vectorStore.docstore._docs.size;

      if (k > 5) {
        k = 5;
      }

      const docs = await vectorStore.similaritySearchWithScore(question, k);

      return {
        question,
        context: combineDocuments(docs),
      };
    },
    ANSWER_PROMPT,
    (input) => {
      tokensIn += countTokens(input.value);
      return input;
    },
    model,
  ]);

  return questionChain.pipe(answerChain);
}

async function run() {
  let chain = await createChain();
  let chat_history = [];

  while (true) {
    const question = await input(chalk.blue("\nQuestion: "));

    switch (question) {
      case "\\q":
      case "quit":
        console.log(chalk.green("\nBye!\n"));
        process.exit(0);
      case "\\c":
      case "clear":
        chat_history = [];
        console.log(chalk.green("\nChat history cleared!\n"));
        break;
      case "":
      case "\\r":
      case "restart":
        chat_history = [];
        chain = await createChain();
        break;
      default:
        try {
          const results = await chain.stream({
            question,
            chat_history,
          });

          const answer = [];

          process.stdout.write("\n");

          for await (const result of results) {
            const content = result.content;

            answer.push(content);
            process.stdout.write(chalk.green(content));
          }

          process.stdout.write("\n");

          const joined = answer.join("");

          tokensOut += countTokens(joined);

          const cost = tokensIn * 0.00003 + tokensOut * 0.00006;

          console.log(
            chalk.dim("\nTokens: %d + %d (%d)"),
            tokensIn,
            tokensOut,
            cost.toFixed(4)
          );

          tokensIn = tokensOut = 0;

          chat_history.push([question, joined]);

          if (chat_history.length > 7) {
            chat_history.shift();
          }
        } catch (error) {
          console.log(chalk.red("An error occured: %s"), error.message);
        }
    }
  }
}

run().catch(console.error);
