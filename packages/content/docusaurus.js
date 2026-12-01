import { visit } from "./markdown-policy.js";
import { embedVideoUrl, validateVideo, watchVideoUrl } from "./video.js";

export function remarkVideo() {
  return (tree) => {
    visit(tree, (node) => {
      if (node.type !== "leafDirective" || node.name !== "video") return;
      const video = validateVideo(node.attributes);
      node.data = {
        hName: "figure",
        hProperties: { className: ["flight7-video"] },
        hChildren: [{
          type: "element",
          tagName: "iframe",
          properties: {
            src: embedVideoUrl(video), title: video.title, loading: "lazy", referrerPolicy: "strict-origin-when-cross-origin",
            allow: "fullscreen; encrypted-media; picture-in-picture", allowFullScreen: true,
          },
          children: [],
        }, {
          type: "element", tagName: "figcaption", properties: {}, children: [{
            type: "element", tagName: "a", properties: { href: watchVideoUrl(video) }, children: [{ type: "text", value: video.title }],
          }],
        }],
      };
    });
  };
}
