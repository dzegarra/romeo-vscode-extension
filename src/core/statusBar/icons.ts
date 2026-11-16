// The codicon of a work item type (011 research R3). Keyed on the icon id Azure DevOps gives the
// type, never on the type's name (constitution I): a custom type has the same set of icons.

const CODICONS: Record<string, string> = {
  icon_book: "book",
  icon_insect: "bug",
  icon_clipboard: "tasklist",
  icon_clipboard_issue: "report",
  icon_crown: "star-full",
  icon_trophy: "milestone",
  icon_list: "checklist",
  icon_test_beaker: "beaker",
  icon_test_case: "beaker",
  icon_test_plan: "notebook",
  icon_test_suite: "folder",
  icon_traffic_cone: "warning",
  icon_chat_bubble: "comment",
  icon_check_box: "check",
  icon_gift: "gift",
  icon_diamond: "diamond",
  icon_star: "star-empty",
  icon_review: "eye",
  icon_megaphone: "megaphone",
  icon_flame: "flame",
  icon_sticky_note: "note",
};

export const UNKNOWN_CODICON = "issues";

export function codiconOf(iconId?: string): string {
  return iconId && Object.hasOwn(CODICONS, iconId) ? CODICONS[iconId]! : UNKNOWN_CODICON;
}
