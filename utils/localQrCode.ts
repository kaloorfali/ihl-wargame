const VERSION = 5;
const SIZE = 17 + VERSION * 4;
const DATA_CODEWORDS = 108;
const ECC_CODEWORDS = 26;
const MAX_BYTE_LENGTH = 106;
const QUIET_ZONE = 4;

const GF_EXP: number[] = [];
const GF_LOG: number[] = new Array(256).fill(0);

let gfValue = 1;
for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = gfValue;
    GF_LOG[gfValue] = i;
    gfValue <<= 1;
    if ((gfValue & 0x100) !== 0) {
        gfValue ^= 0x11D;
    }
}
for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255];
}

function gfMultiply(a: number, b: number): number {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function appendBits(target: number[], value: number, length: number): void {
    for (let i = length - 1; i >= 0; i -= 1) {
        target.push((value >>> i) & 1);
    }
}

function createDataCodewords(text: string): number[] | null {
    const bytes = Array.from(new TextEncoder().encode(text));
    if (bytes.length === 0 || bytes.length > MAX_BYTE_LENGTH) return null;

    const bits: number[] = [];
    appendBits(bits, 0b0100, 4); // Byte mode
    appendBits(bits, bytes.length, 8);
    for (const byte of bytes) {
        appendBits(bits, byte, 8);
    }

    const capacityBits = DATA_CODEWORDS * 8;
    appendBits(bits, 0, Math.min(4, capacityBits - bits.length));
    while (bits.length % 8 !== 0) {
        bits.push(0);
    }

    const data: number[] = [];
    for (let i = 0; i < bits.length; i += 8) {
        data.push(bits.slice(i, i + 8).reduce((value, bit) => (value << 1) | bit, 0));
    }

    const padBytes = [0xEC, 0x11];
    for (let i = 0; data.length < DATA_CODEWORDS; i += 1) {
        data.push(padBytes[i % 2]);
    }

    return data;
}

function createGeneratorPolynomial(degree: number): number[] {
    let result = [1];
    for (let i = 0; i < degree; i += 1) {
        const next = new Array(result.length + 1).fill(0);
        for (let j = 0; j < result.length; j += 1) {
            next[j] ^= result[j];
            next[j + 1] ^= gfMultiply(result[j], GF_EXP[i]);
        }
        result = next;
    }
    return result;
}

function createErrorCorrection(data: number[]): number[] {
    const generator = createGeneratorPolynomial(ECC_CODEWORDS);
    const remainder = new Array(ECC_CODEWORDS).fill(0);

    for (const byte of data) {
        const factor = byte ^ remainder.shift();
        remainder.push(0);
        for (let i = 0; i < ECC_CODEWORDS; i += 1) {
            remainder[i] ^= gfMultiply(generator[i + 1], factor);
        }
    }

    return remainder;
}

function createMatrix(): { modules: number[][]; reserved: boolean[][] } {
    const modules = Array.from({ length: SIZE }, () => new Array(SIZE).fill(0));
    const reserved = Array.from({ length: SIZE }, () => new Array(SIZE).fill(false));

    const setFunction = (x: number, y: number, black: boolean): void => {
        if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
        modules[y][x] = black ? 1 : 0;
        reserved[y][x] = true;
    };

    const drawFinder = (x: number, y: number): void => {
        for (let dy = -1; dy <= 7; dy += 1) {
            for (let dx = -1; dx <= 7; dx += 1) {
                const xx = x + dx;
                const yy = y + dy;
                const isFinder = dx >= 0 && dx <= 6 && dy >= 0 && dy <= 6;
                const isBorder = dx === 0 || dx === 6 || dy === 0 || dy === 6;
                const isCenter = dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4;
                setFunction(xx, yy, isFinder && (isBorder || isCenter));
            }
        }
    };

    drawFinder(0, 0);
    drawFinder(SIZE - 7, 0);
    drawFinder(0, SIZE - 7);

    for (let i = 8; i < SIZE - 8; i += 1) {
        setFunction(i, 6, i % 2 === 0);
        setFunction(6, i, i % 2 === 0);
    }

    const alignmentCenter = SIZE - 7;
    for (let dy = -2; dy <= 2; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
            const distance = Math.max(Math.abs(dx), Math.abs(dy));
            setFunction(alignmentCenter + dx, alignmentCenter + dy, distance !== 1);
        }
    }

    for (let i = 0; i < 9; i += 1) {
        if (i !== 6) {
            setFunction(8, i, false);
            setFunction(i, 8, false);
        }
    }
    for (let i = 0; i < 8; i += 1) {
        setFunction(SIZE - 1 - i, 8, false);
    }
    for (let i = 0; i < 7; i += 1) {
        setFunction(8, SIZE - 1 - i, false);
    }
    setFunction(8, SIZE - 8, true);

    return { modules, reserved };
}

function cloneModules(modules: number[][]): number[][] {
    return modules.map(row => row.slice());
}

function maskBit(mask: number, x: number, y: number): boolean {
    switch (mask) {
        case 0:
            return (x + y) % 2 === 0;
        case 1:
            return y % 2 === 0;
        case 2:
            return x % 3 === 0;
        case 3:
            return (x + y) % 3 === 0;
        case 4:
            return (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0;
        case 5:
            return ((x * y) % 2) + ((x * y) % 3) === 0;
        case 6:
            return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
        case 7:
            return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
        default:
            return false;
    }
}

function drawData(modules: number[][], reserved: boolean[][], codewords: number[], mask: number): void {
    const bits: number[] = [];
    for (const codeword of codewords) {
        appendBits(bits, codeword, 8);
    }

    let bitIndex = 0;
    let upward = true;

    for (let right = SIZE - 1; right >= 1; right -= 2) {
        if (right === 6) right -= 1;

        for (let vertical = 0; vertical < SIZE; vertical += 1) {
            const y = upward ? SIZE - 1 - vertical : vertical;
            for (let dx = 0; dx < 2; dx += 1) {
                const x = right - dx;
                if (reserved[y][x]) continue;

                const bit = bitIndex < bits.length ? bits[bitIndex] === 1 : false;
                bitIndex += 1;
                modules[y][x] = bit !== maskBit(mask, x, y) ? 1 : 0;
            }
        }

        upward = !upward;
    }
}

function formatBits(mask: number): number {
    const data = (0b01 << 3) | mask; // Error correction level L
    let bits = data << 10;
    for (let i = 14; i >= 10; i -= 1) {
        if (((bits >>> i) & 1) !== 0) {
            bits ^= 0x537 << (i - 10);
        }
    }
    return ((data << 10) | bits) ^ 0x5412;
}

function drawFormatBits(modules: number[][], mask: number): void {
    const bits = formatBits(mask);
    const bit = (index: number): number => (bits >>> index) & 1;

    for (let i = 0; i <= 5; i += 1) modules[i][8] = bit(i);
    modules[7][8] = bit(6);
    modules[8][8] = bit(7);
    modules[8][7] = bit(8);
    for (let i = 9; i < 15; i += 1) modules[8][14 - i] = bit(i);

    for (let i = 0; i < 8; i += 1) modules[8][SIZE - 1 - i] = bit(i);
    for (let i = 8; i < 15; i += 1) modules[SIZE - 15 + i][8] = bit(i);
    modules[SIZE - 8][8] = 1;
}

function penaltyScore(modules: number[][]): number {
    let penalty = 0;

    const scoreRun = (values: number[]): void => {
        let runColor = values[0];
        let runLength = 1;
        for (let i = 1; i < values.length; i += 1) {
            if (values[i] === runColor) {
                runLength += 1;
            } else {
                if (runLength >= 5) penalty += 3 + runLength - 5;
                runColor = values[i];
                runLength = 1;
            }
        }
        if (runLength >= 5) penalty += 3 + runLength - 5;
    };

    for (let y = 0; y < SIZE; y += 1) {
        scoreRun(modules[y]);
    }
    for (let x = 0; x < SIZE; x += 1) {
        scoreRun(modules.map(row => row[x]));
    }

    for (let y = 0; y < SIZE - 1; y += 1) {
        for (let x = 0; x < SIZE - 1; x += 1) {
            const color = modules[y][x];
            if (
                modules[y][x + 1] === color
                && modules[y + 1][x] === color
                && modules[y + 1][x + 1] === color
            ) {
                penalty += 3;
            }
        }
    }

    const hasFinderPattern = (values: number[], index: number): boolean => {
        const pattern = [1, 0, 1, 1, 1, 0, 1];
        if (!pattern.every((value, offset) => values[index + offset] === value)) return false;

        const before = index >= 4 && values.slice(index - 4, index).every(value => value === 0);
        const after = index + 11 <= values.length && values.slice(index + 7, index + 11).every(value => value === 0);
        return before || after;
    };

    for (let y = 0; y < SIZE; y += 1) {
        for (let x = 0; x <= SIZE - 7; x += 1) {
            if (hasFinderPattern(modules[y], x)) penalty += 40;
        }
    }
    for (let x = 0; x < SIZE; x += 1) {
        const column = modules.map(row => row[x]);
        for (let y = 0; y <= SIZE - 7; y += 1) {
            if (hasFinderPattern(column, y)) penalty += 40;
        }
    }

    const darkCount = modules.flat().filter(value => value === 1).length;
    const total = SIZE * SIZE;
    penalty += Math.floor(Math.abs(darkCount * 20 - total * 10) / total) * 10;

    return penalty;
}

function matrixToDataUrl(modules: number[][]): string {
    const sizeWithQuietZone = SIZE + QUIET_ZONE * 2;
    const cells: string[] = [];

    for (let y = 0; y < SIZE; y += 1) {
        for (let x = 0; x < SIZE; x += 1) {
            if (modules[y][x] === 1) {
                cells.push(`M${x + QUIET_ZONE} ${y + QUIET_ZONE}h1v1h-1z`);
            }
        }
    }

    const svg = [
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sizeWithQuietZone} ${sizeWithQuietZone}" shape-rendering="crispEdges">`,
        '<rect width="100%" height="100%" fill="#fff"/>',
        `<path fill="#000" d="${cells.join(' ')}"/>`,
        '</svg>',
    ].join('');

    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

export function createQrCodeDataUrl(text: string): string | null {
    const data = createDataCodewords(text);
    if (!data) return null;

    const codewords = [...data, ...createErrorCorrection(data)];
    const { modules: baseModules, reserved } = createMatrix();
    let bestModules: number[][] | null = null;
    let bestPenalty = Number.POSITIVE_INFINITY;

    for (let mask = 0; mask < 8; mask += 1) {
        const modules = cloneModules(baseModules);
        drawData(modules, reserved, codewords, mask);
        drawFormatBits(modules, mask);
        const penalty = penaltyScore(modules);
        if (penalty < bestPenalty) {
            bestPenalty = penalty;
            bestModules = modules;
        }
    }

    return bestModules ? matrixToDataUrl(bestModules) : null;
}
