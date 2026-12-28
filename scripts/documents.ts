/** Documents may change on main without a pull request. The push hook in .githooks has the same rule. */
export const isDocument = (file: string) => /^(docs|hub)\/|^[^/]+\.md$/.test(file);
