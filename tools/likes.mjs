// Counts likes: the thumbs-up reactions on each script's issue, written to index.json (the "likes"
// job, once a day). Needs GITHUB_TOKEN and GITHUB_REPOSITORY; runs no submitted code.
import { readIndex, writeIndex, isMain } from "./util.mjs";

export async function countLikes({ repo = process.env.GITHUB_REPOSITORY, token = process.env.GITHUB_TOKEN, fetcher = fetch, index = readIndex() } = {}) {
  let changed = 0;
  for (const e of index.scripts) {
    if (!Number.isInteger(e.issue)) continue;
    const res = await fetcher(`https://api.github.com/repos/${repo}/issues/${e.issue}`, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "openwick-community-scripts", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
    if (!res.ok) continue;
    const likes = Number((await res.json())?.reactions?.["+1"]);
    if (Number.isInteger(likes) && likes >= 0 && likes !== e.likes) {
      e.likes = likes;
      changed++;
    }
  }
  if (changed) writeIndex(index);
  return changed;
}

if (isMain(import.meta.url)) console.log(`Likes changed on ${await countLikes()} scripts`);
