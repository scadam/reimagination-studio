# Bringing the files back

Read this at step 10. The user expects in `output/` the files of their size and nothing else: the deck, and the sample data (the
demonstration documents) and the plugin when the size made them. The movie plays in the deck, so the video stays in the Studio unless the user asked
for it ("get me the video for [organisation]"). Bringing them back is part of the run, never a step to hand over to the user, and no file
is too large for Cowork: a large one comes in parts. Cowork cannot reach the Studio's download links, so each file comes back inside
the connector's answers. Cowork keeps only the kinds of file it knows (a ZIP, an Office file, a PDF), so every part comes as a small
ZIP holding it, and Cowork saves each as a file of its own; `scripts/fetch_artifact.py` finds those files where Cowork keeps them,
opens the ZIPs and puts the file together.

This procedure is for the **workshop's own files**. For a requested original public example, follow
reimagination-studio-get-files instead. A missing single-part library ZIP can be requested once with `if_not_saved`
and verified whole. Never substitute a library file for a workshop file, or invent a replacement.

## Each file: the deck first, then the documents and the plugin

**For `build_customer_demo` only:** use the returned artifact IDs, not a search for recent files. For its two
validated ZIPs that fit `limits.inline_max_mb`, try `get_artifact` with `inline: true` first. For a whole file
use the command below without `--parts`, checking the size and SHA-256 from the job. On `SAVED`, go straight to
**Publish** for that file. If the host did not save it,
use the normal ZIP parts below for the remaining attempts. The deck always uses parts. Check the job's size and
hash against each transfer. Do not publish a file that differs. After all attempts, report any missing file and
give the signed-in `downloads_url` from the job as recovery, not a signed file URL or a claim of delivery.

1. Call `get_artifact` with its `artifact_id` and `inline: false`: every file then comes in parts, as ZIPs that Cowork keeps as
   they are (a whole Office file can be changed on its way into Cowork). Use `artifact.sha256`, `artifact.bytes`,
   `artifact.file_name` and the top-level `parts` and `parts_arg`. The ZIP wrapper's hash is not the file's hash.
2. Call `get_artifact` with the same `artifact_id` and `part: 1`, then `part: 2`, and so on to the last part,
   one at a time: wait for each answer before asking for the next. Each part comes as a ZIP holding it; each answer says which part
   comes next; the last one repeats `parts_arg`. You do not need to note where Cowork saves them, or open the ZIPs yourself.
3. Run with the figures from the first answer, not `part.zip`. If Cowork gives a path for a saved file, pass it
   with `--look-in`. Do not try to copy base64 from a chat message.

   ```bash
   python3 "$SKILL_DIR/scripts/fetch_artifact.py" --artifact-id "<artifact_id>" --sha256 "<sha256>" --bytes <bytes> --parts "<parts_arg>" --out "working/rs-demo/<slug>/out/<file_name>"
   ```

   Leave out `--parts` only for a file an older Studio sent whole; `--parts` also takes the answer's `parts` list as it is. Add
   `--look-in "<path>"` for any place Cowork said it saved a part. The script looks first
   where Cowork keeps what tools return (its agent's tool-results folders), then in the rest of the workspace, opens the ZIPs the parts
   came in, joins the parts in order and writes the file only when its SHA-256 matches; a figure copied wrongly does not stop it.
4. Stop immediately on a refusal. Otherwise do what its last lines say:

| It prints | Do |
|---|---|
| `SAVED <path> ...` | Publish the file as its `NEXT:` line says (below) |
| `PARTS MISSING: <n>,<n> of <total>`, attempt 1 or 2 of 3 | Ask `get_artifact` for exactly those parts again, one at a time, then run the same command again |
| `DOWNLOAD BLOCKED`, attempt 1 or 2 of 3 | Call `get_artifact` again for the first answer and then every part, one at a time, and run the command again with the new answer's figures |
| `This was attempt 3 of 3: stop here.` | Stop trying this file. In the reply, say in one line that it could not be brought into Cowork, with the script's reason, and that "get me the deck for [organisation]" tries again in Cowork |

Every file gets three attempts, and the script, not the file's size, decides when a file has failed. Never tell the user a file is
too large to bring into Cowork. Never try another way to fetch it (a download link, the user's PC): the parts are the way into Cowork.
Never send them to Reimagination Studio to download a file (its Export menu, a download link, or the workshop's page) instead of
bringing it into `output/`: not while it has an attempt left, and not for a file that is in `output/`.

## Publish

`output/` is the user's own Cowork folder: saving a file there is not publishing, sharing or sending it. Publish each file brought
back once with `CopyArtifact(surface="output", source="working/rs-demo/<slug>/out/<file>", destination="<file>")`; if it reports
"not visible yet", retry the same call. Should it refuse a video the user asked for (an MP4), put the MP4 alone in a zip named after
it (`<file_name>.zip`), publish that instead, and say so in the reply. Confirm each with Glob in `output/` before saying it is ready.
Write no other file to `output/`: the reply says what each file is for and what to do next.
