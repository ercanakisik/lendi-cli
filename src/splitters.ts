import { Document } from "langchain/document";
import {
  CharacterTextSplitterParams,
  TextSplitter,
  TextSplitterChunkHeaderOptions,
} from "langchain/text_splitter";

export class PageSplitter
  extends TextSplitter
  implements CharacterTextSplitterParams
{
  separator = "\f";

  constructor(fields?: Partial<CharacterTextSplitterParams>) {
    super(fields);
    this.separator = fields?.separator ?? this.separator;
  }

  async splitText(text: string): Promise<string[]> {
    return this.splitOnSeparator(text, this.separator);
  }

  async createDocuments(
    texts: string[],
    metadatas?: Record<string, any>[],
    chunkHeaderOptions?: TextSplitterChunkHeaderOptions
  ): Promise<Document[]> {
    const docs = await super.createDocuments(
      texts,
      metadatas,
      chunkHeaderOptions
    );

    for (let i = 0; i < docs.length; i++) {
      docs[i].metadata.page = i + 1;
    }

    return docs;
  }
}
