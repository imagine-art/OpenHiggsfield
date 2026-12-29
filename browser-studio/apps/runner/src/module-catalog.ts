/** Requests select only a catalog ID. Paths in files are relative to the pinned Git tree. */
interface Module {
  repo: string;
  commit: string;
  python: string;
  vendor: string;
  entry: string;
  adapter: string;
  files: string[];
}

export const modules: Record<string, Module> = {
  turbo: {
    repo: 'harry0703/MoneyPrinterTurbo', commit: 'f7045ec6bbfebfcc670db2033c3ba238d96e1f58', python: '3.11',
    vendor: '../../../vendor/turbo', entry: 'app/services/task.py', adapter: './modules/turbo.py',
    files: ['app', 'cli.py', 'config.example.toml', 'pyproject.toml', 'requirements.txt'],
  },
  shorts: {
    repo: 'Anil-matcha/AI-Youtube-Shorts-Generator', commit: 'c37c47be524451ce0cb961dcf6d607f15ccf89ff', python: '3.11',
    vendor: '../../../vendor/shorts', entry: 'shorts_generator/__init__.py', adapter: './modules/shorts.py',
    files: ['shorts_generator', 'requirements.txt', 'requirements-local.txt'],
  },
  chatterbox: {
    repo: 'resemble-ai/chatterbox', commit: 'cc812d31d4a9b05452a1b906b086f5417a4cbd4a', python: '3.11',
    vendor: '../../../vendor/chatterbox', entry: 'src/chatterbox/mtl_tts.py', adapter: './modules/chatterbox.py',
    files: ['src/chatterbox', 'pyproject.toml', 'README.md'],
  },
  masis: {
    repo: 'masis-ai/masis-dub', commit: 'c344fc010af74e67926d1fb3bf396612f6925e9f', python: '3.11',
    vendor: '../../../vendor/masis-dub', entry: 'masis_dub/cli.py', adapter: './modules/masis.py',
    files: ['masis_dub', 'pyproject.toml', 'README.md'],
  },
  musetalk: {
    repo: 'TMElyralab/MuseTalk', commit: '69963839c0cdb66f63a6530c98a329dc3015138b', python: '3.10',
    vendor: '../../../vendor/musetalk', entry: 'scripts/inference.py', adapter: './modules/musetalk.py',
    files: [
      'scripts/__init__.py', 'scripts/inference.py', 'requirements.txt',
      'musetalk/models/unet.py', 'musetalk/models/vae.py', 'musetalk/utils/__init__.py',
      'musetalk/utils/audio_processor.py', 'musetalk/utils/blending.py', 'musetalk/utils/utils.py',
    ],
  },
};
