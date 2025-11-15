import childProcess from 'node:child_process';
import https from 'node:https';
import fs from 'node:fs/promises';
import path from 'node:path';
const outDir = path.resolve(import.meta.dirname, '../bin/');
const releaseDataRaw = await new Promise((resolve, reject) => {
    const req = https.request(
        'https://api.github.com/repos/Xandaros/ic10lsp/releases/latest',
        {
            headers: {
                // HACK: GitHub does not like raw NodeJS user agents...
                'user-agent':
                    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36 Edg/142.0.3595.80'
            }
        }
    );
    req.on('response', (res) => {
        if (!res.statusCode || res.statusCode < 200 || res.statusCode >= 300) {
            reject(
                new Error(
                    `Request failed with status code ${res.statusCode}: ${res.statusMessage}`
                )
            );
            return;
        }
        let rawData = '';
        res.on('data', (chunk) => {
            if (chunk instanceof Buffer) {
                rawData += chunk.toString('utf-8');
            } else if (typeof chunk === 'string') {
                rawData += chunk;
            } else {
                res.emit(
                    'error',
                    new Error(
                        `Unknown data type ${typeof chunk} came down pipe`
                    )
                );
            }
        });
        res.on('end', () => {
            resolve(rawData);
        });
        res.on('error', (err) => {
            reject(err);
        });
    });
    req.end();
});
const releaseData = JSON.parse(releaseDataRaw);
const latestTag = releaseData.tag_name;
console.info(`Latest LSP release is ${latestTag}`);
await fs.mkdir(outDir, {
    recursive: true
});
console.info(`Downloading Windows LSP...`);
const dlWindows = childProcess.spawn(
    `npx --yes download-cli -e -o ${outDir} https://github.com/Xandaros/ic10lsp/releases/latest/download/ic10lsp-${latestTag}-windows.zip`,
    {shell: true}
);
console.info('Downloading Linux LSP...');
const dlLinux = childProcess.spawn(
    `npx --yes download-cli -e -o ${outDir} https://github.com/Xandaros/ic10lsp/releases/latest/download/ic10lsp-${latestTag}-linux.tar.gz`,
    {shell: true}
);
let waiting = 2;
dlWindows.stdout.pipe(process.stdout);
dlWindows.stderr.pipe(process.stderr);
dlLinux.stdout.pipe(process.stdout);
dlLinux.stderr.pipe(process.stderr);
dlWindows.on('exit', (code, signal) => {
    waiting -= 1;
    if (code !== 0) {
        process.exitCode = code;
    }
    if (signal !== null) {
        process.exitCode = 1;
    }
});
dlLinux.on('exit', (code, signal) => {
    waiting -= 1;
    if (code !== 0) {
        process.exitCode = code;
    }
    if (signal !== null) {
        process.exitCode = 1;
    }
});
const sleep = async (duration) => {
    return new Promise((resolve) => setTimeout(resolve, duration));
};
await new Promise(async (resolve) => {
    do {
        await sleep(500);
    } while (waiting > 0);
    resolve();
});
if (process.platform === 'linux') {
    console.info('Setting Linux LSP to executable...');
    childProcess.spawnSync(`chmod u+x ${outDir}/ic10lsp`);
}
