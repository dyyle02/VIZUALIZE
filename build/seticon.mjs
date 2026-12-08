// Puts the VIZUALIZE icon and name into the packaged .exe (no Wine needed)
import fs from 'node:fs';
import * as ResEdit from 'resedit';
import * as PELibrary from 'pe-library';

const [exePath, icoPath] = process.argv.slice(2);
const exe = PELibrary.NtExecutable.from(fs.readFileSync(exePath), { ignoreCert: true });
const res = PELibrary.NtExecutableResource.from(exe);
const ico = ResEdit.Data.IconFile.from(fs.readFileSync(icoPath));
const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
const groupId = groups.length ? groups[0].id : 1;
const lang = groups.length ? groups[0].lang : 1033;
ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, groupId, lang, ico.icons.map((i) => i.data));

const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0];
if (vi) {
  vi.setStringValues({ lang: 1033, codepage: 1200 }, {
    FileDescription: 'VIZUALIZE', ProductName: 'VIZUALIZE', CompanyName: 'Dylan Le', OriginalFilename: 'VIZUALIZE.exe', InternalName: 'VIZUALIZE',
  });
  vi.outputToResourceEntries(res.entries);
}
res.outputResource(exe);
fs.writeFileSync(exePath, Buffer.from(exe.generate()));
console.log('icon set on', exePath);
