// What the chat's controller needs from its host, so that it does not know VS Code:
// the view, the settings, the open files, notices, and storage. `platform/` gives the
// VS Code ones; the tests give fakes.

import type {
  AgentBackend,
  HostMessage,
  QuestionId,
} from '../../../chat-core/src/index.ts';
import type {Combo, Router} from '../services/router-models.ts';

/** The view, through which the controller draws. */
export interface ChatView {
  post(message: HostMessage): void;
  /** The view is open (its page has loaded once). */
  readonly shown: boolean;
}

/** The chat's settings, read when they are needed. */
export interface ChatSettings {
  /** The chosen model file (`~` expanded), `hermes`, or '' (none). */
  readonly model: string;
  readonly suraesPath: string;
  /** The sandboxed Hermes launcher. */
  readonly hermesPath: string;
  /** The open folder on disk (the first), where the agents work. */
  readonly folder: string | undefined;
  /** `suraes agent` on the open folder instead of a plain chat. */
  readonly agent: boolean;
  readonly agentContextLength: number;
  readonly contextLength: number;
  readonly languageReference: boolean;
  readonly think: boolean;
  readonly systemMessage: string;
  /** Open the diff of each change the agent proposes. */
  readonly agentShowDiff: boolean;
  /** The folder is trusted (Workspace Trust). */
  readonly trusted: boolean;
  /** Hermes makes changes without asking: in a trusted folder, unless set to ask. */
  readonly hermesAutoEdits: boolean;
  /** The model Hermes answers with, of its list ("custom:9router-azure:suraes");
   *  empty: the default of its config.yaml. */
  readonly hermesModel: string;
  /** The setting's model folders, as written. */
  readonly modelFolders: readonly string[];
  readonly speech: {
    readonly model: string;
    readonly language: string;
    readonly prompt: string;
    readonly autoSend: boolean;
  };
}

/** The file or selection that goes with a message. */
export interface FileContext {
  /** As the view shows it: `app.ts:3–9`. */
  readonly label: string;
  /** Its path in the project. */
  readonly file: string;
  readonly line?: number;
  /** As the model reads it: the path, the lines, and the text in a fence. */
  readonly prompt: string;
}

/** A change the agent asked for: the file, its old and new text, the whole file or a
 *  part. */
export interface ProposedEdit {
  readonly path: string;
  readonly old: string;
  readonly new: string;
  readonly whole: boolean;
}

/** The editor around the chat. */
export interface Workspace {
  /** The current file or selection of the last editor. */
  context(): FileContext | undefined;
  openFile(rel: string, line?: number): Promise<void>;
  showDiff(id: QuestionId, edit: ProposedEdit): Promise<void>;
  closeDiff(id: QuestionId): void;
  /** Replaces the selection of the last editor. */
  insert(code: string): Promise<void>;
  newFile(code: string, lang: string): Promise<void>;
  copy(text: string): Promise<void>;
  openLink(url: string): void;
}

/** Notices and the host's own pickers. */
export interface HostUi {
  /** A warning; resolves to the action chosen, if any. */
  warn(message: string, ...actions: string[]): Promise<string | undefined>;
  error(message: string): void;
  openSettings(): void;
  chooseModel(): Promise<void>;
  setupHermes(): Promise<void>;
}

/** Values kept between windows (VS Code's Memento). */
export interface KeyValue {
  get<T>(key: string): T | undefined;
  update(key: string, value: unknown): void;
}

/** How the controller makes its agents (the tests give fakes). */
export interface Agents {
  suraes(
    command: string,
    args: readonly string[],
    head?: readonly string[],
  ): AgentBackend;
  hermes(launcher: string, project: string): AgentBackend;
  hermesReady(launcher: string): boolean;
  /** This machine's 9router as Hermes knows it (its log, its provider), if any. */
  router(): Router | undefined;
  /** The combos of that 9router, with their strategies. */
  combos(router: Router): Promise<Combo[]>;
}
