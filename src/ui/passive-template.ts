// SPDX-License-Identifier: Apache-2.0
const textTags = new Set("b blockquote br code dd div dl dt em i kbd li mark ol p pre s samp small span strong sub sup u ul".split(" "));
const textAttributes = new Set(["class", "dir", "lang", "title"]);

export function clonePassiveTemplate(document: Document, template: HTMLTemplateElement): DocumentFragment | null {
  for (const element of template.content.querySelectorAll("*")) {
    if (element.namespaceURI !== "http://www.w3.org/1999/xhtml" || !textTags.has(element.localName) ||
        [...element.attributes].some(attribute => !textAttributes.has(attribute.name))) return null;
  }
  return document.importNode(template.content, true);
}
