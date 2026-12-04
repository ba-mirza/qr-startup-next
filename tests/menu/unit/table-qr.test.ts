import { expect, it } from "vitest";
import {
  issueQrSchema,
  toOptionValue,
} from "../../../src/features/manage-qr/model/issue-qr.schema";

it("сохраняет назначение QR меню и подпись стола без внешних пробелов", () => {
  const option = toOptionValue("menu", "table");
  expect(issueQrSchema.parse({ option, label: "  Стол 12  " })).toEqual({
    option: "menu:table",
    label: "Стол 12",
  });
});
