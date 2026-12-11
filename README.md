# Ripple · Light after dark

Remove a technology and follow the consequences through seven electric lighting designs and two parts. Everything runs locally in the browser. There is no build step, API key or narrator.

## Run

From this folder, serve the files over HTTP with Python 3.

```sh
python -m http.server 4831 --bind 127.0.0.1
```

Open [Ripple](http://127.0.0.1:4831/). Use Ctrl+C to stop the server. Opening the HTML directly may prevent the browser from loading modules and JSON.

Share copies a result and a URL. For example, [remove phosphor coatings](http://127.0.0.1:4831/?off=phosphors). Localhost links require a server on the recipient's computer. To share across devices, serve this directory on a reachable static host with JavaScript MIME support for `.mjs` files.

## Check the model

Use Node.js 18 or newer. No packages are required.

```sh
node validate.mjs
node --test engine.test.mjs
```

The offline validator checks IDs, reference types, missing nodes, unused technologies and sources, cycles, reasons, evidence flags, source titles and URL syntax. Reading the sources and assessing the evidence are human review steps. The model rejects every cycle because the engine has no concept of time or bootstrapping.

For a live check, install Poppler's `pdfinfo` on your PATH and run `node validate.mjs --links`. This contacts the URLs in the file and checks each PDF page number against the document length. Review changed URLs before running it on a contribution.

## How the model works

[lighting.json](lighting.json) contains the complete model. Keys are stable IDs. Each edge points from a design to a job it needs, or from a job to a provider. A provider can itself be a design.

- A technology works unless it is in the removal set.
- A capability uses the first working or saved provider in its `any` list. It fails when none remain. It is saved if it uses a later provider or its selected provider is saved.
- A design needs every capability in its `all` list. Any failure takes precedence. Otherwise a substitution anywhere on the selected paths saves the design.
- A design marked `"part": true` appears in the parts row and is excluded from totals. Even when a lamp fails, its working parts can be available. An unused spare can fail without affecting the design that could use it.

`evaluate(model, removed)` in [engine.mjs](engine.mjs) returns a map of every result and ordered lists of designs and parts. Each result contains its state, selected provider where relevant and recursive steps with reasons, evidence and child results. The UI renders this trace directly. URLs store only removed technology IDs in `off`, so links use the current version of the model.

### Scope

Electric lighting only. Removing a technology means these designs stop working in our model. It doesn’t mean they were never invented. We assume power, drive circuits and other unlisted parts are available. Order is a modeling choice. Substitutes can be different versions of the design. Jobs are evaluated independently. A working result does not certify that every combination of parts is compatible or equally efficient.

Sealed glass includes lamp envelopes and the glass plates of a liquid crystal cell. Plastic plates can substitute in the cell only. The stable link ID `coil` now covers tungsten wire in all three filament forms. The hot cathode uses the coiled form. Bulb gas fill and vacuum bulbs refer to alternative finished bulb interiors. Phosphor coatings cover multiple formulations. The four LCD backlights are a partial list. When they all fail, the evidence notice links to the omitted xenon example and DOE's discussion of hybrid white light.

## Add a node

1. In `lighting.json`, choose a unique lowercase ID using letters, digits and hyphens, beginning with a letter. Add a technology as an ID and display name, or a capability or design as an object with a `name` and a nonempty `any` or `all` list respectively. For each technology, design or part, include a one-line explanation in `hints` drawn from its cited reasons.
2. Add the source title and URL to `sources`. Prefer links to the specific page supporting the connection. Every edge needs an `id`, a short `why` and at least one source key. For example, the following existing edge belongs to the filament capability.

   ```json
   {"id":"carbon","why":"Edison’s team made incandescent bulbs with carbonized cotton filaments.","sources":["carbon"]}
   ```

3. Connect the new node to its users. For substitutes, put the preferred provider first. Set `"thin": true` on an indirectly supported edge. For a known gap in coverage, add `incomplete` with a `note` and `source` key to the capability, as in `backlight`.
4. Add a removal case in [engine.test.mjs](engine.test.mjs). Run both checks and review the affected chains in the app. New technologies and designs get fallback graphics. Custom artwork lives in [art.mjs](art.mjs).
5. [Open a pull request](https://github.com/Kishanr7/ripple/compare) describing the evidence, assumptions and changes in outcomes.
