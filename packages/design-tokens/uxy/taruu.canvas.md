Taken from the design canvas artifact 139ee3f5-3dd5-4bcc-85aa-871e2754076b version 1798099682-b42b, file project/ds/taruu/tokens.css, on 2026-12-24.

# The canvas token sheet (reference)

`taruu.canvas.css` and `taruu.canvas.json` are byte copies of the owner's Taruu token sheet on the
design canvas (`ds/taruu/tokens.css` and its `tokens.json`, the board "הפלטה מגיעה מהפתיחה"). They are
the reference the Taruu product reproduces (docs/DESIGN_TOKENS.md §11.6); nothing builds from them.
`src/uxy/taruu-canvas.contract.test.ts` holds `products/taruu/` to them.

The sheet changes on the canvas first. To refresh: copy both files from the canvas as they are,
update the line above (artifact, version, file, date), and run the package tests; the contract test
names every token that moved and every token the sheet added that no mapping covers yet.
