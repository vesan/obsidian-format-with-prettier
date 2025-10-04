import micromatch from "micromatch";

import { App, EventRef, Notice, TFile, normalizePath } from "obsidian";

import { type Config } from "prettier";

const PRETTIER_CONFIG_PATH = normalizePath("prettierrc.json");

export class PrettierConfigLoader {
  private options: Config = {};

  constructor(
    private readonly app: App,
    private readonly registerEvent: (eventRef: EventRef) => void,
  ) {}

  private async readPrettierConfigFile() {
    const file = this.app.vault.getFileByPath(PRETTIER_CONFIG_PATH);

    if (!file) {
      return {};
    }

    const fileContents = await this.app.vault.read(file);
    const options = JSON.parse(fileContents) as Config;

    return options;
  }

  private async loadPrettierOptions() {
    try {
      const options = await this.readPrettierConfigFile();

      this.options = options;
    } catch {
      new Notice(
        `Failed to parse prettier options from ${PRETTIER_CONFIG_PATH}`,
      );

      this.options = {};
    }
  }

  async onload() {
    const handleConfigFileChange = (file: TFile) => {
      if (file.path === PRETTIER_CONFIG_PATH) {
        void this.loadPrettierOptions();
      }
    };

    this.app.workspace.onLayoutReady(() => {
      // this will be also triggered when the vault is 1st loaded
      this.registerEvent(this.app.vault.on("create", handleConfigFileChange));
      this.registerEvent(this.app.vault.on("delete", handleConfigFileChange));
      this.registerEvent(this.app.vault.on("modify", handleConfigFileChange));
    });

    await this.loadPrettierOptions();
  }

  getOptions(filePath: string) {
    return mergeOverrides(this.options, filePath);
    // const options = await resolveConfig(filePath);
    // return this.options;
  }
}

function mergeOverrides(config: Config, filePath: string) {
  const { overrides, ...options } = config;
  if (filePath && overrides) {
    // const relativeFilePath = path.relative(
    //   path.dirname(PRETTIER_CONFIG_PATH),
    //   filePath,
    // );
    for (const override of overrides) {
      if (
        pathMatchesGlobs(
          // relativeFilePath,
          filePath,
          override.files,
          override.excludeFiles,
        )
      ) {
        Object.assign(options, override.options);
      }
    }
  }

  console.log({ options });

  return options;
}

// Based on eslint: https://github.com/eslint/eslint/blob/master/lib/config/config-ops.js
function pathMatchesGlobs(
  filePath: string,
  patterns: string | string[],
  excludedPatterns?: string | string[],
) {
  const patternList = Array.isArray(patterns) ? patterns : [patterns];
  // micromatch always matches against basename when the option is enabled
  // use only patterns without slashes with it to match minimatch behavior
  const [withSlashes, withoutSlashes] = partition(patternList, (pattern) =>
    pattern.includes("/"),
  );

  return (
    micromatch.isMatch(filePath, withoutSlashes, {
      ignore: excludedPatterns,
      basename: true,
      dot: true,
    }) ||
    micromatch.isMatch(filePath, withSlashes, {
      ignore: excludedPatterns,
      basename: false,
      dot: true,
    })
  );
}

function partition<Element>(
  array: Array<Element>,
  predicate: (value: Element) => boolean,
): [Array<Element>, Array<Element>] {
  const result: [Array<Element>, Array<Element>] = [[], []];

  for (const value of array) {
    result[predicate(value) ? 0 : 1].push(value);
  }

  return result;
}
