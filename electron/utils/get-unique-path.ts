import fs from "fs";
import { format, parse } from "path";

/**
 * Returns filePath if it's free, otherwise appends " (1)", " (2)", ...
 * before the extension until an unused path is found.
 */
const getUniquePath = (filePath: string) => {
  const { dir, name, ext } = parse(filePath);
  let candidate = filePath;
  let counter = 1;

  while (fs.existsSync(candidate)) {
    candidate = format({ dir, name: `${name} (${counter})`, ext });
    counter++;
  }

  return candidate;
};

export default getUniquePath;
