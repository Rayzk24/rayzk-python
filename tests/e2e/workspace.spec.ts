import { readFile } from "node:fs/promises";
import { test, expect, login, code, run } from "./fixture";
test("real Pyodide: stdout, Unicode input, REPL, traceback, reset and infinite-loop Stop", async ({
  page,
}) => {
  await login(page);
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(true);
  const out = page.getByTestId("console-output");
  await run(page, 'print("hello")');
  await expect(out).toContainText("hello");
  await run(page, 'name = input("Quel est ton nom ?")\nprint("Bonjour", name)');
  await expect(
    page.getByText("Quel est ton nom ?", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Réponse Python").fill("Élodie 🐍");
  await page.getByLabel("Réponse Python").press("Enter");
  await expect(out).toContainText("Bonjour Élodie 🐍");
  await run(page, "for i in range(5):\n    print(i)");
  await expect(out).toContainText("0\n1\n2\n3\n4");
  await page.getByLabel("Expression Python").fill("12 ** 2");
  await page.getByLabel("Expression Python").press("Enter");
  await expect(out).toContainText("144");
  await page.getByLabel("Expression Python").fill('len("Rayzk")');
  await page.getByLabel("Expression Python").press("Enter");
  await expect(out).toContainText("\n5\n");
  await page.getByLabel("Expression Python").fill("name");
  await page.getByLabel("Expression Python").press("Enter");
  await expect(out).toContainText("'Élodie 🐍'");
  await run(page, 'print("avant")\n1 / 0');
  await expect(out).toContainText("ZeroDivisionError");
  await expect(page.locator(".cm-error-line")).toHaveCount(1);
  await page.getByRole("button", { name: 'File "main.py", line 2' }).click();
  await run(page, "while True:\n    pass");
  await page.getByRole("button", { name: "Stop", exact: true }).click();
  await expect(page.getByRole("button", { name: "Exécuter" })).toBeEnabled({
    timeout: 60000,
  });
  await run(page, 'print("après stop")');
  await expect(out).toContainText("après stop");
  await page.getByRole("button", { name: "Reset Python", exact: true }).click();
  await expect(page.getByRole("button", { name: "Exécuter" })).toBeEnabled({
    timeout: 60000,
  });
  await page.getByLabel("Expression Python").fill("name");
  await page.getByLabel("Expression Python").press("Enter");
  await expect(out).toContainText("NameError");
});
test("autosave, offline recovery, library, import confirmation and export", async ({
  page,
  backend,
}) => {
  await login(page);
  await code(page, "# sauvegarde\nprint(42)");
  await expect(page.getByRole("status")).toHaveText("Sauvegardé");
  expect(
    [...backend.values()].find((d) => d.kind === "draft")?.content,
  ).toContain("42");
  await page.reload();
  await expect(page.getByLabel("Code Python")).toContainText("print(42)");
  await page.getByRole("button", { name: "Garder ce code", exact: true }).click();
  await page.getByLabel("Nom", { exact: true }).fill("Boucles");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Enregistrer", exact: true })
    .click();
  await expect(page.getByRole("status")).toHaveText("Sauvegardé");
  await page.getByLabel("Ouvrir la bibliothèque").click();
  await page.getByLabel("Renommer Boucles").click();
  await page.getByLabel("Nom", { exact: true }).fill("Tri insertion");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Enregistrer" })
    .click();
  await expect(page.getByRole("status")).toHaveText("Sauvegardé");
  await page
    .getByRole("button", { name: "Brouillon Ton espace de travail principal" })
    .click();
  await page
    .locator("input[type=file]")
    .setInputFiles({
      name: "test.py",
      mimeType: "text/x-python",
      buffer: Buffer.from('print("importé")'),
    });
  await expect(page.getByRole("dialog")).toContainText(
    "Remplacer le brouillon",
  );
  await page.getByRole("button", { name: "Remplacer", exact: true }).click();
  await expect(page.getByLabel("Code Python")).toContainText("importé");
  const downloadPromise = page.waitForEvent("download");
  await page.getByLabel("Télécharger .py").click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("main.py");
  expect(await readFile((await download.path())!, "utf8")).toBe(
    'print("importé")',
  );
  await expect(page.getByRole("status")).toHaveText("Sauvegardé");
  await page.context().setOffline(true);
  await code(page, 'print("hors ligne")');
  await expect(page.getByRole("status")).toContainText("sauvegardé localement");
  await page.context().setOffline(false);
  await expect(page.getByRole("status")).toHaveText("Sauvegardé");
  expect(
    [...backend.values()].find((d) => d.kind === "draft")?.content,
  ).toContain("hors ligne");
  await page.getByLabel("Supprimer Tri insertion").click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Supprimer", exact: true })
    .click();
  await expect(page.getByLabel("Supprimer Tri insertion")).toHaveCount(0);
});
test("auth storage choices, logout, themes and responsive widths", async ({
  page,
}) => {
  await login(page, false);
  expect(
    await page.evaluate(() => localStorage.getItem("rayzk-python.auth")),
  ).toBeNull();
  expect(
    await page.evaluate(() =>
      Boolean(sessionStorage.getItem("rayzk-python.auth")),
    ),
  ).toBe(true);
  await page.getByLabel("Passer au thème clair").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.getByLabel("Code Python")).toBeVisible();
  await expect(page.getByRole("button", { name: "Exécuter" })).toBeEnabled({
    timeout: 60000,
  });
  await page.getByLabel("Passer au thème sombre").click();
  for (const width of [375, 390, 430, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    if (width < 700) {
      await page.getByRole("button", { name: "Console", exact: true }).click();
      await expect(page.getByLabel("Console Python")).toBeVisible();
      await page.getByRole("button", { name: "Éditeur", exact: true }).click();
    }
    await page.screenshot({ path: `test-results/workspace-dark-${width}.png` });
  }
  await page.getByLabel("Passer au thème clair").click();
  await page.screenshot({ path: "test-results/workspace-light-1440.png" });
  await page.getByLabel("Compte", { exact: true }).click();
  await page.getByRole("button", { name: "Déconnexion", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Connexion", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => sessionStorage.getItem("rayzk-python.auth")),
  ).toBeNull();
  await login(page, true);
  expect(
    await page.evaluate(() =>
      Boolean(localStorage.getItem("rayzk-python.auth")),
    ),
  ).toBe(true);
  expect(
    await page.evaluate(() => sessionStorage.getItem("rayzk-python.auth")),
  ).toBeNull();
});
test("empty and repeated input, multiline REPL, keyboard execution and stdout flood", async ({
  page,
}) => {
  await login(page);
  const out = page.getByTestId("console-output");
  await run(
    page,
    'a = input("Premier : ")\nb = input("Second : ")\nprint(repr(a), repr(b))',
  );
  await page.getByLabel("Réponse Python").press("Enter");
  await expect(page.getByText("Second :", { exact: true })).toBeVisible();
  await page.getByLabel("Réponse Python").fill("fin");
  await page.getByLabel("Réponse Python").press("Enter");
  await expect(out).toContainText("'' 'fin'");
  for (const command of [
    "def double(x):",
    "    return x * 2",
    "",
    "double(21)",
  ]) {
    await expect(page.getByLabel("Expression Python")).toBeEnabled();
    await page.getByLabel("Expression Python").fill(command);
    await page.getByLabel("Expression Python").press("Enter");
  }
  await expect(out).toContainText("42");
  await expect(page.getByRole("button", { name: "Exécuter" })).toBeEnabled();
  await code(page, 'print("raccourci")');
  await page.getByLabel("Code Python").press("ControlOrMeta+Enter");
  await expect(out).toContainText("raccourci");
  await run(page, 'while True:\n    print("sortie")');
  await expect(out).toContainText("sortie");
  await page.getByRole("button", { name: "Stop", exact: true }).click();
  await expect(page.getByRole("button", { name: "Exécuter" })).toBeEnabled({
    timeout: 60000,
  });
});

test("visual polish: title, login controls and input answer in both themes", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("Rayzk Python");
  await expect(page.getByRole("textbox", { name: "Email" })).toBeVisible();
  const checkbox = page.getByRole("checkbox", { name: "Rester connecté sur cet appareil" });
  await checkbox.check();
  expect(await checkbox.evaluate((node) => getComputedStyle(node).appearance)).toBe("none");
  await page.screenshot({ path: "test-results/login-dark-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: "test-results/login-dark-mobile.png" });
  await login(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  const out = page.getByTestId("console-output");
  await run(page, 'print("hello")');
  await expect(out).toContainText("hello");
  await run(page, 'age = input("salut")\nprint(age)');
  await page.getByLabel("Réponse Python").fill("J'ai 10 ans");
  await page.getByLabel("Réponse Python").press("Enter");
  const answer = page.locator(".output-input-answer");
  await expect(answer).toContainText("J'ai 10 ans");
  expect(await answer.evaluate((node) => getComputedStyle(node).marginLeft)).not.toBe("0px");
  await page.getByLabel("Expression Python").fill("12 ** 2");
  await page.getByLabel("Expression Python").press("Enter");
  await expect(out).toContainText("144");
  await page.screenshot({ path: "test-results/console-dark.png" });
  await page.getByLabel("Passer au thème clair").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.screenshot({ path: "test-results/console-light.png" });
  await page.getByLabel("Compte", { exact: true }).click();
  await page.getByRole("button", { name: "Déconnexion", exact: true }).click();
  await expect(page.getByRole("button", { name: "Connexion", exact: true })).toBeVisible();
  await page.screenshot({ path: "test-results/login-light-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: "test-results/login-light-mobile.png" });
});

test("console focus and CodeMirror occurrence highlights", async ({ page }) => {
  await login(page);
  const repl = page.getByLabel("Expression Python");
  const output = page.getByTestId("console-output");
  await repl.focus();
  for (const expression of ["12 ** 2", "len('Rayzk')", "6 * 7"]) {
    await expect(repl).toBeFocused();
    await repl.fill(expression);
    await repl.press("Enter");
    await expect(repl).toBeEnabled();
    await expect(repl).toBeFocused();
  }
  await expect(output).toContainText("144");
  await expect(output).toContainText("42");

  await run(page, 'first = input("Premier : ")\nsecond = input("Second : ")\nprint(first, second)');
  const answer = page.getByLabel("Réponse Python");
  await expect(answer).toBeFocused();
  await answer.fill("un");
  await answer.press("Enter");
  await expect(answer).toBeFocused();
  await answer.fill("deux");
  await answer.press("Enter");
  await expect(output).toContainText("un deux");
  await expect(repl).toBeFocused();

  await run(page, 'import time\ntime.sleep(0.5)\nanswer = input("Encore : ")');
  const editor = page.getByLabel("Code Python");
  await editor.click();
  await expect(answer).toBeVisible();
  await expect(editor).toBeFocused();

  await code(page, "rayzk = 1\nprint(rayzk)\nprint(rayzk)");
  await editor.press("ControlOrMeta+Home");
  for (let i = 0; i < 5; i++) await editor.press("Shift+ArrowRight");
  for (const theme of ["dark", "light"]) {
    await expect(page.locator(".cm-selectionMatch")).toHaveCount(2);
    const colors = await page.evaluate(() => ({
      selection: getComputedStyle(document.querySelector(".cm-selectionBackground")!).backgroundColor,
      match: getComputedStyle(document.querySelector(".cm-selectionMatch")!).backgroundColor,
    }));
    expect(colors.selection).not.toBe(colors.match);
    expect(colors.match).toMatch(/^rgba?\(10, 132, 255/);
    if (theme === "dark") await page.getByLabel("Passer au thème clair").click();
  }
  await editor.click();
  await expect(editor).toBeFocused();
});

test("editor search, replace and bracket matching in both themes", async ({ page }) => {
  await login(page);
  const editor = page.getByLabel("Code Python");
  await code(page, "lait = 1\nprint(lait)\nprint(lait)");
  await editor.press("ControlOrMeta+Home");
  for (let i = 0; i < 4; i++) await editor.press("Shift+ArrowRight");
  for (const theme of ["dark", "light"]) {
    await expect(page.locator(".cm-selectionMatch")).toHaveCount(2);
    const colors = await page.evaluate(() => ({
      selection: getComputedStyle(document.querySelector(".cm-selectionBackground")!).backgroundColor,
      match: getComputedStyle(document.querySelector(".cm-selectionMatch")!).backgroundColor,
    }));
    expect(colors.selection).not.toBe(colors.match);
    expect(colors.match).toMatch(/^rgba?\(10, 132, 255/);
    if (theme === "dark") await page.getByLabel("Passer au thème clair").click();
  }

  await editor.press("ControlOrMeta+f");
  const find = page.getByRole("textbox", { name: "Rechercher" });
  const replace = page.getByRole("textbox", { name: "Remplacer par" });
  await expect(find).toBeFocused();
  await expect(find).toHaveValue("lait");
  await page.getByRole("button", { name: "Suivant" }).click();
  await expect(page.locator(".cm-searchMatch-selected")).toHaveCount(1);
  await page.getByRole("button", { name: "Précédent" }).click();
  await expect(page.locator(".cm-searchMatch-selected")).toHaveCount(1);
  await replace.fill("eau");
  await page.getByRole("button", { name: "Remplacer", exact: true }).click();
  await expect(editor).toContainText("eau");
  await page.getByRole("button", { name: "Tout remplacer" }).click();
  await expect(editor).not.toContainText("lait");
  await expect(editor).toContainText("print(eau)");
  await find.fill("eau");
  await replace.fill("");
  await page.getByRole("button", { name: "Tout remplacer" }).click();
  await expect(editor).not.toContainText("eau");

  await find.press("Escape");
  await editor.focus();
  await editor.press("ControlOrMeta+h");
  await expect(find).toBeFocused();
  await page.getByRole("button", { name: "Fermer" }).click();
  await page.getByRole("button", { name: "Rechercher et remplacer" }).click();
  await expect(find).toBeFocused();
  await expect(page.getByRole("button", { name: "Suivant" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Précédent" })).toBeVisible();
  await page.getByRole("button", { name: "Fermer" }).click();

  for (const theme of ["light", "dark"]) {
    await code(page, "value = ([{}])");
    for (const steps of [9, 10, 11]) {
      await editor.press("ControlOrMeta+Home");
      for (let i = 0; i < steps; i++) await editor.press("ArrowRight");
      await expect(page.locator(".cm-matchingBracket")).toHaveCount(2);
      const color = await page.locator(".cm-matchingBracket").first().evaluate(
        (node) => getComputedStyle(node).backgroundColor,
      );
      expect(color).toMatch(/^rgba?\(10, 132, 255/);
    }
    if (theme === "light") await page.getByLabel("Passer au thème sombre").click();
  }
  await editor.press("ControlOrMeta+f");
  await expect(find).toBeFocused();
  expect(await page.locator(".cm-panels").evaluate(
    (node) => getComputedStyle(node).backgroundColor,
  )).not.toBe("rgba(0, 0, 0, 0)");
});

test("whitespace selections and literal operator typography in both themes", async ({ page }) => {
  await login(page);
  const editor = page.getByLabel("Code Python");
  for (const theme of ["dark", "light"]) {
    for (const selection of [" ", "    ", "\t", "\n", "lait", " lait"]) {
      await code(page, `${selection}\nx\n${selection}\nx\n${selection}`);
      await editor.press("ControlOrMeta+Home");
      await expect(page.locator(".cm-selectionMatch")).toHaveCount(0);
      for (let i = 0; i < selection.length; i++) await editor.press("Shift+ArrowRight");
      await expect(page.locator(".cm-selectionMatch")).toHaveCount(/\S/.test(selection) ? 2 : 0);
    }
    await code(page, "# != == >= <= -> => ===");
    await expect(editor).toHaveText("# != == >= <= -> => ===");
    expect(await editor.evaluate((node) => getComputedStyle(node).fontVariantLigatures)).toBe("none");
    const features = await editor.evaluate((node) => getComputedStyle(node).fontFeatureSettings);
    for (const feature of ["liga", "clig", "dlig", "calt"]) expect(features).toContain(`"${feature}" 0`);
    if (theme === "dark") await page.getByLabel("Passer au thème clair").click();
  }
});

test("run shortcut is contextual and never submits REPL or pending input", async ({ page }) => {
  await login(page);
  const editor = page.getByLabel("Code Python");
  const repl = page.getByLabel("Expression Python");
  const output = page.getByTestId("console-output");
  await code(page, 'count = globals().get("count", 0) + 1\nprint("execution", count)');
  await editor.press("ControlOrMeta+Enter");
  await expect(output).toContainText("execution 1");
  await repl.fill('print("REPL-not-submitted")');
  await repl.press("ControlOrMeta+Enter");
  await expect(output).toContainText("execution 2");
  await expect(output).not.toContainText("REPL-not-submitted");
  await expect(repl).toBeEnabled();
  await editor.press("ControlOrMeta+f");
  const find = page.getByRole("textbox", { name: "Rechercher" });
  await find.fill("count");
  await find.press("ControlOrMeta+Enter");
  const replace = page.getByRole("textbox", { name: "Remplacer par" });
  await replace.fill("counter");
  await replace.press("ControlOrMeta+Enter");
  await page.getByRole("button", { name: "Fermer" }).click();
  await repl.fill("count");
  await repl.press("Enter");
  await expect(output).toContainText(">>> count\n2\n");
  await expect(output).not.toContainText("execution 3");
  await repl.fill("12 ** 2");
  await repl.press("Enter");
  await expect(output).toContainText("144");

  await run(page, 'name = input("Nom : ")\nprint("Bonjour", name)');
  const answer = page.getByLabel("Réponse Python");
  await expect(answer).toBeFocused();
  await answer.fill("Rayzk");
  await answer.press("ControlOrMeta+Enter");
  await expect(answer).toBeVisible();
  await expect(answer).toHaveValue("Rayzk");
  await expect(output).not.toContainText("Bonjour Rayzk");
  await editor.press("ControlOrMeta+Enter");
  await expect(answer).toBeVisible();
  await answer.press("Enter");
  await expect(output).toContainText("Bonjour Rayzk");
});

test("search panel polish preserves options, keyboard focus and compact layouts", async ({ page }) => {
  await login(page);
  await code(page, "lait Lait laitier\nlait");
  await page.getByLabel("Code Python").press("ControlOrMeta+f");
  const find = page.getByRole("textbox", { name: "Rechercher" });
  await find.fill("lait");
  await find.press("ArrowRight");
  await expect(page.locator(".cm-searchMatch")).toHaveCount(4);
  await find.press("Tab");
  await expect(page.getByRole("button", { name: "Suivant" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Précédent" })).toBeFocused();
  const caseOption = page.getByRole("checkbox", { name: "Respecter la casse" });
  await caseOption.focus();
  await page.keyboard.press("Space");
  await expect(caseOption).toBeChecked();
  await expect(page.locator(".cm-searchMatch")).toHaveCount(3);
  await page.getByRole("checkbox", { name: "Mot entier" }).check();
  await expect(page.locator(".cm-searchMatch")).toHaveCount(2);
  await page.getByRole("checkbox", { name: "Expression régulière" }).check();
  await find.fill("lait|Lait");
  await find.press("ArrowRight");
  await expect(page.locator(".cm-searchMatch")).toHaveCount(3);
  expect(await caseOption.evaluate((node) => getComputedStyle(node).appearance)).toBe("none");
  for (const theme of ["dark", "light"]) {
    for (const width of [1440, 375]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(find).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      expect(await page.locator(".cm-search").evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
      await find.focus();
      await expect(find).toBeFocused();
      await page.screenshot({ path: `test-results/search-panel-${theme}-${width}.png` });
    }
    if (theme === "dark") await page.getByLabel("Passer au thème clair").click();
  }
  await page.getByRole("button", { name: "Fermer" }).click();
  await expect(find).toHaveCount(0);
});

test("selected search initializes immediately and keeps a live result counter", async ({ page }) => {
  await login(page);
  const editor = page.getByLabel("Code Python");
  await code(page, "self self self\nsolo");
  await editor.press("ControlOrMeta+Home");
  for (let i = 0; i < 4; i++) await editor.press("Shift+ArrowRight");
  await editor.press("ControlOrMeta+f");
  const find = page.getByRole("textbox", { name: "Rechercher" });
  const count = page.getByRole("status", { name: "Résultats de recherche" });
  await expect(find).toHaveValue("self");
  await expect(page.locator(".cm-searchMatch")).toHaveCount(3);
  await expect(page.locator(".cm-searchMatch-selected")).toHaveCount(1);
  await expect(count).toHaveText("1 / 3");
  await page.getByRole("button", { name: "Suivant" }).click();
  await expect(count).toHaveText("2 / 3");
  await page.getByRole("button", { name: "Précédent" }).click();
  await expect(count).toHaveText("1 / 3");
  await find.fill("");
  await expect(page.locator(".cm-searchMatch")).toHaveCount(0);
  for (const [character, total] of [["s", 4], ["e", 3], ["l", 3], ["f", 3]] as const) {
    await find.pressSequentially(character);
    await expect(page.locator(".cm-searchMatch")).toHaveCount(total);
    await expect(count).toContainText(`/ ${total}`);
  }
  await find.fill("absent");
  await expect(count).toHaveText("Aucun résultat");
  await expect(page.locator(".cm-searchMatch")).toHaveCount(0);
  await expect(page.locator(".cm-selectionMatch")).toHaveCount(0);
  await find.fill("solo");
  await expect(count).toHaveText("1 résultat");
  await expect(page.locator(".cm-searchMatch-selected")).toHaveCount(1);
  await find.fill("self");
  for (const theme of ["dark", "light"]) {
    const colors = await page.evaluate(() => ({
      active: getComputedStyle(document.querySelector(".cm-searchMatch-selected")!).backgroundColor,
      other: getComputedStyle(document.querySelector(".cm-searchMatch:not(.cm-searchMatch-selected)")!).backgroundColor,
      manual: getComputedStyle(document.querySelector(".cm-selectionBackground")!).backgroundColor,
    }));
    expect(new Set(Object.values(colors)).size).toBe(3);
    expect(colors.active).toMatch(/^rgba?\(10, 132, 255/);
    expect(colors.other).toMatch(/^rgba?\(10, 132, 255/);
    await expect(page.getByRole("button", { name: "Remplacer", exact: true })).toHaveCSS(
      "background-color", theme === "dark" ? "rgb(8, 9, 13)" : "rgb(239, 241, 245)",
    );
    await page.screenshot({ path: `test-results/search-results-${theme}.png` });
    if (theme === "dark") await page.getByLabel("Passer au thème clair").click();
  }
  for (const [name, description] of [
    ["Respecter la casse", "Distingue les majuscules et les minuscules."],
    ["Expression régulière", "Utilise une expression régulière pour la recherche."],
    ["Mot entier", "Recherche uniquement le mot complet."],
  ] as const) {
    const option = page.getByRole("checkbox", { name });
    await expect(option).toHaveAttribute("title", description);
    await expect(option).toHaveAttribute("aria-description", description);
  }
});

test("library metadata saves, filters, edits and remembers recent choices", async ({ page, backend }) => {
  await login(page);
  const save = page.locator(".keep-code");
  async function saveAs(name: string, type?: string, topic?: string) {
    await save.click();
    await page.getByLabel("Nom", { exact: true }).fill(name);
    if (type) await page.getByRole("radio", { name: type, exact: true }).check();
    else await page.getByRole("radio", { name: "Aucun" }).check();
    if (topic) await page.locator('input[name="topic"]').fill(topic);
    await page.getByRole("dialog").getByRole("button", { name: "Enregistrer", exact: true }).click();
    await expect(page.getByRole("status")).toHaveText("Sauvegardé");
  }
  await saveAs("Ancien style");
  await saveAs("TP boucle", "Cours");
  await saveAs("Exo listes", undefined, "Classes");
  await saveAs("Entraînement Pokémon", "Entraînement", "classes");
  expect([...backend.values()].find((doc) => doc.name === "Ancien style")?.code_type).toBeNull();
  expect([...backend.values()].find((doc) => doc.name === "TP boucle")?.code_type).toBe("Cours");
  expect([...backend.values()].find((doc) => doc.name === "Exo listes")?.topic).toBe("Classes");
  expect([...backend.values()].find((doc) => doc.name === "Entraînement Pokémon")?.topic).toBe("Classes");
  await save.click();
  await expect(page.getByRole("radio", { name: "Entraînement" })).toBeChecked();
  await expect(page.locator('input[name="topic"]')).toHaveValue("Classes");
  await page.getByRole("button", { name: "Annuler" }).click();
  await page.reload();
  await expect(page.getByLabel("Code Python")).toBeVisible();
  await save.click();
  await expect(page.getByRole("radio", { name: "Entraînement" })).toBeChecked();
  await expect(page.locator('input[name="topic"]')).toHaveValue("Classes");
  await page.getByRole("button", { name: "Annuler" }).click();

  await page.getByLabel("Ouvrir la bibliothèque").click();
  const library = page.getByLabel("Bibliothèque", { exact: true });
  const allCodes = library.locator(".library-item");
  await expect(allCodes.getByText("Ancien style")).toBeVisible();
  await expect(allCodes.getByText("Classes", { exact: true }).first()).toBeVisible();
  await page.screenshot({ path: "test-results/library-metadata-desktop.png" });
  await page.getByRole("combobox", { name: "Filtrer par type" }).click();
  await page.getByRole("option", { name: "Entraînement" }).click();
  await expect(allCodes.getByText("Entraînement Pokémon")).toBeVisible();
  await expect(allCodes.getByText("TP boucle")).toHaveCount(0);
  await page.getByRole("combobox", { name: "Filtrer par thème" }).click();
  await page.getByRole("option", { name: "Classes" }).click();
  await page.getByRole("combobox", { name: "Filtrer par type" }).click();
  await page.getByRole("option", { name: "Tous les types" }).click();
  await expect(allCodes.getByText("Exo listes")).toBeVisible();
  await expect(allCodes.getByText("TP boucle")).toHaveCount(0);
  await page.getByRole("combobox", { name: "Filtrer par type" }).click();
  await page.getByRole("option", { name: "Entraînement" }).click();
  await page.getByLabel("Rechercher dans la bibliothèque").fill("pokémon");
  await expect(allCodes.getByText("Entraînement Pokémon")).toBeVisible();
  await page.getByLabel("Rechercher dans la bibliothèque").fill("absent");
  await expect(library.getByText("Aucun code ne correspond aux filtres.")).toBeVisible();
  await page.getByLabel("Rechercher dans la bibliothèque").fill("");
  await page.getByLabel("Renommer Entraînement Pokémon").click();
  await page.getByLabel("Nom", { exact: true }).fill("Projet Pokémon");
  await page.getByRole("radio", { name: "Projet", exact: true }).check();
  await page.locator('input[name="topic"]').fill("Boucles");
  await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("status")).toHaveText("Sauvegardé");
  await expect(allCodes.getByText("Projet Pokémon")).toHaveCount(0);
  await page.getByRole("combobox", { name: "Filtrer par type" }).click();
  await page.getByRole("option", { name: "Tous les types" }).click();
  await page.getByRole("combobox", { name: "Filtrer par thème" }).click();
  await page.getByRole("option", { name: "Tous les thèmes" }).click();
  await expect(allCodes.getByText("Projet Pokémon")).toBeVisible();
  await expect(allCodes.getByText("Boucles", { exact: true })).toBeVisible();
  const draft = [...backend.values()].find((doc) => doc.kind === "draft");
  expect(draft?.code_type).toBeUndefined();
  expect(draft?.topic).toBeUndefined();
  await page.setViewportSize({ width: 375, height: 812 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByLabel("Renommer Projet Pokémon").click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: "test-results/library-metadata-mobile.png" });
  await page.getByRole("button", { name: "Annuler" }).click();
  await page.getByLabel("Passer au thème clair").click();
  await page.setViewportSize({ width: 768, height: 900 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(allCodes.getByText("Projet Pokémon")).toBeVisible();
  await save.click();
  await page.getByLabel("Nom", { exact: true }).fill("Sauvegarde clavier");
  await page.getByLabel("Nom", { exact: true }).press("Enter");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(allCodes.getByText("Sauvegarde clavier")).toBeVisible();
  await save.click();
  await page.getByLabel("Nom", { exact: true }).press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("library custom filters persist and reset across views and reloads", async ({ page, backend }) => {
  const owner = "a1111111-1111-4111-a111-111111111111";
  for (const [id, name, type, topic] of [
    ["c1111111-1111-4111-a111-111111111111", "Pokémon classes", "Entraînement", "Classes"],
    ["c2222222-2222-4222-a222-222222222222", "Cours fichiers", "Cours", "Fichiers"],
  ] as const) backend.set(id, { id, user_id: owner, kind: "saved", name, code_type: type, topic, content: "pass", revision: 1, updated_at: new Date().toISOString() });
  await login(page);
  await page.getByLabel("Ouvrir la bibliothèque").click();
  const library = page.getByLabel("Bibliothèque", { exact: true });
  const type = page.getByRole("combobox", { name: "Filtrer par type" });
  const topic = page.getByRole("combobox", { name: "Filtrer par thème" });
  const search = page.getByLabel("Rechercher dans la bibliothèque");
  await type.click();
  await expect(type).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(type).toBeFocused();
  await expect(type).toHaveAttribute("aria-expanded", "false");
  await type.press("ArrowDown");
  await expect(page.getByRole("listbox", { name: "Filtrer par type" })).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(type).toContainText("Cours");
  await expect(library.getByText("Cours fichiers")).toBeVisible();
  await type.click();
  await page.getByLabel("Code Python").click();
  await expect(type).toHaveAttribute("aria-expanded", "false");
  await type.click();
  await page.getByRole("option", { name: "Entraînement" }).click();
  await topic.click();
  await page.getByRole("option", { name: "Classes" }).click();
  await search.fill("pokémon");
  await expect(library.getByText("Pokémon classes")).toBeVisible();
  await expect(library.getByText("Cours fichiers")).toHaveCount(0);
  await page.getByLabel("Fermer la bibliothèque").click();
  await page.getByLabel("Ouvrir la bibliothèque").click();
  await expect(type).toContainText("Entraînement");
  await expect(topic).toContainText("Classes");
  await expect(search).toHaveValue("pokémon");
  await page.reload();
  await page.getByLabel("Ouvrir la bibliothèque").click();
  await expect(type).toContainText("Entraînement");
  await expect(topic).toContainText("Classes");
  await expect(search).toHaveValue("pokémon");
  await page.getByRole("button", { name: "Effacer la recherche" }).click();
  await expect(search).toHaveValue("");
  await expect(search).toBeFocused();
  await expect(type).toContainText("Entraînement");
  await expect(topic).toContainText("Classes");
  for (const [theme, width] of [["dark", 1440], ["dark", 768], ["dark", 375], ["light", 375]] as const) {
    if (theme === "light") await page.getByLabel("Passer au thème clair").click();
    await page.setViewportSize({ width, height: 900 });
    await topic.click();
    await expect(page.getByRole("listbox", { name: "Filtrer par thème" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/library-filters-${theme}-${width}.png` });
    await page.keyboard.press("Escape");
  }
  await page.getByRole("button", { name: "Réinitialiser" }).click();
  await expect(type).toContainText("Tous les types");
  await expect(topic).toContainText("Tous les thèmes");
  await expect(search).toHaveValue("");
  expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("rayzk-python.library-filters.")))).toHaveLength(0);
  await expect(library.getByText("Cours fichiers")).toBeVisible();
  await page.evaluate(() => localStorage.setItem("rayzk-python.library-filters.a1111111-1111-4111-a111-111111111111", JSON.stringify({ type: "Invalide", topic: "supprimé", text: "Pokémon" })));
  await page.getByLabel("Fermer la bibliothèque").click();
  await page.getByLabel("Ouvrir la bibliothèque").click();
  await expect(type).toContainText("Tous les types");
  await expect(topic).toContainText("Tous les thèmes");
  await expect(search).toHaveValue("Pokémon");
});


test("garder un exercice, reprendre un code et retrouver le brouillon", async ({ page, backend }) => {
  await login(page);
  await code(page, 'print("Exercice de NSI")');
  await page.getByLabel("Code Python").press("ControlOrMeta+s");
  await expect(page.getByRole("dialog")).toHaveAccessibleName("Garder ce code");
  await page.getByLabel("Nom", { exact: true }).fill("Exercice listes");
  await page.getByLabel("Nom", { exact: true }).press("Enter");
  await expect(page.getByRole("status")).toHaveText("Sauvegardé");
  await code(page, 'print("Exercice complété")');
  await page.getByLabel("Code Python").press("ControlOrMeta+s");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("status")).toHaveText("Sauvegardé");
  const saved = [...backend.values()].filter((doc) => doc.kind === "saved");
  expect(saved).toHaveLength(1);
  expect(saved[0]?.content).toContain("Exercice complété");
  await page.getByRole("button", { name: "Brouillon", exact: true }).click();
  await expect(page.getByLabel("Code Python")).toContainText("Exercice de NSI");
  await page.reload();
  await page.getByLabel("Ouvrir la bibliothèque").click();
  await page.getByRole("button", { name: "Reprendre Exercice listes", exact: true }).click();
  await expect(page.getByLabel("Code Python")).toContainText("Exercice complété");
  await page.setViewportSize({ width: 320, height: 720 });
  expect(await page.evaluate(() => getComputedStyle(document.querySelector(".topbar")!).width)).toBe("320px");
  expect(await page.evaluate(() => document.querySelector(".topbar")!.scrollWidth)).toBeLessThanOrEqual(320);
  await page.screenshot({ path: "test-results/workspace-recent-mobile.png" });
});
