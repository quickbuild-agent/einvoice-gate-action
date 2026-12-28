# E-Invoice Gate Action

Validate **XRechnung XML** and **ZUGFeRD PDF** invoices in GitHub Actions with the [E-Invoice Gate](https://einvoice-gate.quynguyenbac.workers.dev) API.

> **Pre-flight JS Checks (not full KoSIT EN 16931).** The API runs deterministic JavaScript checks (BR-CO arithmetic, BR-DE presence rules, codelists, dates, credit notes). A green result is a fast pre-flight signal, not an official KoSIT / Schematron EN 16931 certification. Run the official KoSIT validator on the extracted XML for the final verdict.

## Usage

```yaml
- uses: quickbuild-agent/einvoice-gate-action@v1
  with:
    files: "invoices/*.xml"   # glob or path; XML or PDF, comma/newline separated
    fail-on-warning: "false"
```

The step fails if any matched invoice fails validation, and writes a summary table with rule IDs to the workflow run summary.

## Inputs

| Input | Default | Description |
|---|---|---|
| `files` | `invoices/*.xml` | Glob or path to XML/PDF invoices. Supports `*`, `**`, `?`, `{xml,pdf}`. |
| `api-url` | `https://einvoice-gate.quynguyenbac.workers.dev` | Base URL of the E-Invoice Gate API. |
| `fail-on-warning` | `false` | Also fail when an invoice only has warnings. |

## Outputs

| Output | Description |
|---|---|
| `checked` | Number of invoice files checked. |
| `failed` | Number of invoice files that failed. |

## Example summary

| File | Result | Format | Profile | Rule IDs |
|---|---|---|---|---|
| `fixtures/valid-xrechnung.xml` | ✅ valid | cii | xrechnung | — |
| `fixtures/broken-xrechnung.xml` | ❌ invalid | cii | xrechnung | BR-CO-10, BR-CO-14, BR-CO-16, BR-DE-15, BR-DE-IBAN |

## REST API

- `POST /v1/validate` — validate XRechnung XML / ZUGFeRD PDF
- `POST /v1/parse` — parse invoice into JSON
- `POST /v1/generate` — generate XRechnung XML or ZUGFeRD PDF from JSON

Docs: https://einvoice-gate.quynguyenbac.workers.dev/docs · OpenAPI: https://einvoice-gate.quynguyenbac.workers.dev/openapi.json · Source: https://github.com/quickbuild-agent/einvoice-gate

Free tier: 10 requests per IP per day; above that the API answers HTTP 402 (x402). The action reports a 402 as a failed check.

## Fixtures

- `fixtures/valid-xrechnung.xml` — clean XRechnung CII sample
- `fixtures/broken-xrechnung.xml` — deliberately broken sample (arithmetic + missing buyer reference + bad IBAN)
- `fixtures/valid-zugferd.pdf` — clean ZUGFeRD PDF sample
- `invoices/valid-xrechnung.xml` — copy used by the default glob

## License

MIT
