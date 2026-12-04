import { describe, expect, it } from "vitest";
import { categorySchema, itemSchema } from "../../../src/modules/menu/model/editor.schema";

describe("категория", () => {
  it("удаляет пробелы по краям названия", () => {
    expect(categorySchema.parse({ name: "  Напитки  " }).name).toBe("Напитки");
  });
  it("отклоняет пустое название", () => {
    expect(categorySchema.safeParse({ name: "  " }).success).toBe(false);
  });
});

describe("блюдо", () => {
  const dish = {
    categoryId: "debf3667-f426-41bb-8a0f-ee13c098042d",
    name: "Чай",
    price: 500,
    isAvailable: false,
  };

  it("позволяет сохранить временно недоступное блюдо", () => {
    expect(itemSchema.parse(dish)).toMatchObject(dish);
  });

  it.each([{ categoryId: "" }, { name: "  " }, { price: -1 }, { price: Infinity }])(
    "отклоняет некорректное поле %o",
    (change) => expect(itemSchema.safeParse({ ...dish, ...change }).success).toBe(false),
  );
});
