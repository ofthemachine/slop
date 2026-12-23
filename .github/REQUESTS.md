# Adding a kind of slop

People ask for a piece by filling in a form in `ISSUE_TEMPLATE/`. Each kind has its own; `poem.yml` is the one to copy.

1. **Copy `poem.yml` to `<kind>.yml`.** Change its name, description, title and label (`<kind>:request`), then create that label in the repository. GitHub silently drops a label that doesn't exist, and requests are found by it.
2. **Ask for as little as you can.** Two or three required answers, the rest optional. Use a placeholder to show a good answer, a dropdown only when the choices really are fixed, and one short line of help a field.
3. **Match the program that reads it.** GitHub turns each answer into a heading and text: `### Machine`, then what they typed. The first step of the kind's recipe reads those headings, so a label and the program change together. An empty optional answer arrives as `_No response_`.
4. **Treat answers as material, never instructions.** Anyone can write anything. A person reads each request before an AI sees it.
5. **Keep the last question.** Nobody's words or username go into a permanent record unless they ticked the box saying so.
6. **Link to it** with `issues/new?template=<kind>.yml`. A field's `id` fills it in: `&machine=Printer`.

Blank issues are off, so every issue is a request, an idea or a problem.
