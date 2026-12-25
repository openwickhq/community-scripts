# OpenWick community scripts

Indicators and strategies written by OpenWick users, for everyone to use. In
[OpenWick](https://github.com/openwickhq/OpenWick), open **Indicators → Community** to browse them,
see one run on your own chart, read its code and add it.

Nothing here is investment advice. A strategy's results on past data say nothing certain about the
future.

## Using a script

Scripts you add run in OpenWick's sandbox: they get the chart's bars and their own inputs and give
back lines and markers. They have no internet and no access to your portfolio, journal, alerts or
settings, and one that runs for more than 5 seconds is stopped. How that works:
[community-scripts.md](https://github.com/openwickhq/OpenWick/blob/main/docs/community-scripts.md).

To use a script in alerts or change it, choose **Make it mine** on its page: it's copied into your own
scripts, after you've read it.

## Publishing yours

1. Write it in OpenWick's Script editor (the format:
   [custom-indicators.md](https://github.com/openwickhq/OpenWick/blob/main/docs/custom-indicators.md)).
   A community script is a single `export default` and doesn't use `import`: every helper is on `ta`.
2. Choose **Publish**. OpenWick checks it, then opens this repository's form, filled in. Or open the
   form yourself: [Publish a script](../../issues/new?template=publish.yml).
3. Submit it. The checks run and comment on the issue: the format, a run on the library's test data
   (BTC daily, 2018 to 2025) and, for a strategy, a backtest there.
4. A maintainer reads the code and publishes it. It shows in OpenWick within the hour.

To update a script, submit it again with the same name. Only its author can. The version goes up, and
its likes stay.

Scripts are published under the MIT License, with your GitHub name as the author.

## Likes and reports

A like is a thumbs-up on the script's first issue; the counts are updated once a day. If a script
doesn't work, misleads or doesn't belong here, [report it](../../issues/new?template=report.yml).

## For developers

`index.json` lists the scripts, and `scripts/<id>.js` holds each one:

```json
{ "scripts": [{ "id": "ema-trend", "name": "EMA trend", "kind": "strategy", "author": "github-login",
  "version": 1, "sha256": "…", "description": "…", "tags": ["trend"], "created": "2027-01-05",
  "updated": "2027-01-05", "likes": 0, "issue": 7, "lines": 16,
  "stats": { "data": "BTC daily 2018 to 2025", "netPct": 0, "trades": 0, "winPct": 0, "maxDrawdownPct": 0, "profitFactor": 0 } }] }
```

`sha256` is the fingerprint of the script file's exact bytes; OpenWick refuses code that doesn't match.

## For maintainers

How a submission moves:

- **check.yml**, when an issue made with the form is opened or edited. Its test job runs the
  submitted code, so it has no token permissions and no secrets, and the code runs in a separate Node
  process under Node's permission model: no network, processes, workers or file writes, reads only
  OpenWick's indicator code, 512 MB of memory and 15 seconds (`tools/runner.mjs`). Its report job
  comments and labels (`checks-passed` or `needs-changes`), and runs no submitted code. An edit takes
  off `approved`.
- **publish.yml**, when you add the `approved` label. The checks run again in the same locked way.
  The publish job, which can push, never runs submitted code: it takes the code from the issue,
  refuses it unless its fingerprint matches what the checks ran, writes `scripts/<id>.js` and
  `index.json`, comments, labels `published` and closes the issue.
- **likes.yml**, daily: thumbs-up counts into `index.json`.
- **test.yml**: the tools' own tests (`node --test tools/*.test.mjs`).

Before approving, read the code. Look for anything that isn't indicator math: strings built up and
run, attempts to reach globals, huge loops, misleading names or results. The automatic numbers come
from the same run as the code, so a script built to fake them could; your reading is the check on
that.

Setting up a copy of this repository:

- Create the labels `publish`, `report`, `approved`, `checks-passed`, `needs-changes` and `published`.
- Keep Actions able to push to `main` (or allow `github-actions[bot]` past branch protection).
- The tools use OpenWick's own rules for scripts, from a checkout of
  [openwickhq/OpenWick](https://github.com/openwickhq/OpenWick) (`main`, or the repository variable
  `OPENWICK_REF`). To run them locally: `OW_APP_DIR=/path/to/OpenWick node --test tools/*.test.mjs`.
