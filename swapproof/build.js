"use strict";const fs=require("node:fs");
const script=src=>"<script>\n"+src+"\n</script>";
// Keep six inline scripts (existing ui-smoke contract) while bundling the local case module.
const bundles=[["engine.js"],["fixtures.js","local-store.js"],["app.js","local-ui.js"],["public-path.js"]];
const raw=JSON.parse(fs.readFileSync("public-path-receipt.json","utf8"));
const bound="window.PublicPathReceipt="+JSON.stringify(raw).replace(/</g,"\\u003c")+";";
const html=fs.readFileSync("page-head.html","utf8")
  +bundles.map(files=>script(files.map(x=>fs.readFileSync(x,"utf8")).join("\n"))).join("\n")
  +"\n"+script(bound)
  +"\n"+script(fs.readFileSync("public-path-ui.js","utf8"))
  +"\n</body></html>\n";
fs.writeFileSync("SwapProof-Lab.html",html,"utf8");console.log("Generated standalone HTML",Buffer.byteLength(html),"bytes.");
