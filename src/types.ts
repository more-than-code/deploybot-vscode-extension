export interface RestartPolicy {
  name?: string;
  maximumRetryCount?: number;
}

export interface LogConfig {
  type?: string;
  config?: Record<string, string>;
}

export interface DeployConfig {
  // required
  imageName: string;

  // optional
  imageTag?: string;
  serviceName?: string;
  volumeMounts?: Record<string, string>;
  files?: Record<string, string>;

  // required
  autoRemove: boolean;

  // optional
  restartPolicy?: RestartPolicy;
  env?: string[];
  ports?: Record<string, string>;
  networks?: Record<string, string>;
  command?: string;
  links?: string[];
  logConfig?: LogConfig;
  shmSize?: number;
}

export default DeployConfig;
