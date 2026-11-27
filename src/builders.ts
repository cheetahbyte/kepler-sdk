import type {
  PluginCommand,
  PluginProvider,
  PluginFileSearchProvider,
  PluginDictationProvider,
  PluginResolver,
  PluginLookAhead,
} from "./contributions";

export const Command = {
  search(config: PluginCommand): PluginCommand {
    return config;
  },
};

export const Provider = {
  results(config: PluginProvider): PluginProvider {
    return config;
  },
};

export const FileSearch = {
  provider(config: PluginFileSearchProvider): PluginFileSearchProvider {
    return config;
  },
};

export const Dictation = {
  provider(config: PluginDictationProvider): PluginDictationProvider {
    return config;
  },
};

export const Widget = {
  inline(config: PluginResolver): PluginResolver {
    return config;
  },
};

export const LookAhead = {
  items(config: PluginLookAhead): PluginLookAhead {
    return config;
  },
};
