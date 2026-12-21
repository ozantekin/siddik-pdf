import type { UpdateUi } from "./updater";
import { create } from "zustand";
import type { MarkupType, RGB, Rect, SearchHit, TextBlock, TextStyle } from "./pdf-engine/text-model";

export type AnnotTool = "text" | "Square" | "Circle" | "Line" | "Arrow" | "FreeText" | "scan" | "select";
export type Mode = "view" | "edit-text" | "add-text" | "pages" | "markup" | "place-signature" | "form" | "note" | "draw";

export type Selection = { kind: "markup"; page: number; index: number } | { kind: "image"; page: number; index: number; bbox: Rect } | { kind: "text"; page: number; block: TextBlock } | null;

export interface EditingState {
  page: number;
  block: TextBlock | null; // null → yeni metin kutusu
  at?: { x: number; y: number };
  text: string;
  style: TextStyle;
  originalFont?: string;
}

interface State {
  fileName: string | null;
  path: string | null;
  sizes: { width: number; height: number }[];
  zoom: number;
  currentPage: number;
  version: number; // her değişiklikte artar → sayfalar yeniden çizilir
  mode: Mode;
  sidebar: boolean;
  editing: EditingState | null;
  selection: Selection;
  markupType: MarkupType;
  markupColor: RGB;
  annotTool: AnnotTool;
  shapeFill: boolean;
  shapeWidth: number;
  commentsTab: boolean;
  signatureDialog: boolean;
  stampDialog: boolean;
  protectDialog: boolean;
  mergeDialog: boolean;
  ocrDialog: boolean;
  drawColor: RGB;
  drawWidth: number;
  drawTool: "pen" | "erase";
  noteEdit: { page: number; index: number; x: number; y: number } | null;
  compressDialog: boolean;
  reportDialog: boolean;
  printDialog: boolean;
  printJob: { urls: string[]; sizes: { width: number; height: number }[] } | null;
  tourOpen: boolean;
  repaired: boolean;
  readOnly: boolean;
  canPrint: boolean;
  aboutDialog: boolean;
  update: UpdateUi;
  settingsDialog: boolean;
  crashBanner: string | null;
  protectedDoc: boolean;
  passwordPrompt: { file: import("./platform/fs").OpenedFile; recovered: boolean; wrong: boolean } | null;
  pendingSignature: { dataUrl: string; w: number; h: number } | null;
  signDate: boolean;
  formTool: "fill" | "check" | "cross";
  formInfo: import("./pdf-engine/text-model").FormInfo | null;
  notice: { text: string; kind: "info" | "warn" | "error" } | null;
  dirty: boolean;
  styleTouched: boolean;
  canUndo: boolean;
  canRedo: boolean;
  hits: SearchHit[];
  hitIndex: number;
  searchOpen: boolean;
  scrollTo: { page: number; y?: number; n: number } | null;
  set: (p: Partial<State>) => void;
}

export const useStore = create<State>((set) => ({
  fileName: null,
  path: null,
  sizes: [],
  zoom: 1,
  currentPage: 0,
  version: 0,
  mode: "view",
  sidebar: true,
  editing: null,
  selection: null,
  markupType: "Highlight",
  markupColor: [1, 0.92, 0.2],
  annotTool: "text",
  shapeFill: false,
  shapeWidth: 2,
  commentsTab: false,
  signatureDialog: false,
  stampDialog: false,
  protectDialog: false,
  mergeDialog: false,
  ocrDialog: false,
  drawColor: [0.9, 0.1, 0.1],
  drawWidth: 3,
  drawTool: "pen",
  noteEdit: null,
  compressDialog: false,
  reportDialog: false,
  printDialog: false,
  printJob: null,
  tourOpen: false,
  repaired: false,
  readOnly: false,
  canPrint: true,
  aboutDialog: false,
  update: null,
  settingsDialog: false,
  crashBanner: null,
  protectedDoc: false,
  passwordPrompt: null,
  pendingSignature: null,
  signDate: false,
  formTool: "fill",
  formInfo: null,
  notice: null,
  dirty: false,
  styleTouched: false,
  canUndo: false,
  canRedo: false,
  hits: [],
  hitIndex: 0,
  searchOpen: false,
  scrollTo: null,
  set: (p) => set(p),
}));
