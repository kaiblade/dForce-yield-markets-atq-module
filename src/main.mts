import fetch from "node-fetch";
import { ContractTag, ITagService } from "atq-types";

const SUBGRAPH_URLS: Record<string, { decentralized: string }> = {
  // All endpoints below correspond to the dForce subgraphs by subgraphs.messari.eth (0x7e8f317a45d67e27e095436d2e0d47171e7c769f)

  // Ethereum Mainnet
  "1": {
    decentralized:
      "https://gateway-arbitrum.network.thegraph.com/api/[api-key]/deployments/id/QmP6bTNozTjdcv9nXvRRzoCV1f3bMh4cuWBDfafARHrQqC",
  },
  // Arbitrum One
  "42161": {
    decentralized:
      "https://gateway-arbitrum.network.thegraph.com/api/[api-key]/deployments/id/QmcwKc7mXADz6rYtGamKGqCE4q7W7Kvms23mJBAnLxxLhs",
  },
  // Polygon
  "137": {
    decentralized:
      "https://gateway-arbitrum.network.thegraph.com/api/[api-key]/deployments/id/QmaVep1sFhuk4DBEGbwP9eVC5QvGnJSJnTbPSXX8rWFpw1",
  },
  // Optimism
  "10": {
    decentralized:
      "https://gateway-arbitrum.network.thegraph.com/api/[api-key]/deployments/id/QmbgU815wywEMAssYhYEwhyM4N5dv31g52NAzsqmV1dc44",
  },
  // BSC
  "56": {
    decentralized:
      "https://gateway-arbitrum.network.thegraph.com/api/[api-key]/deployments/id/QmcG2bqn2j5UYN1joW2DzEuq9S62e4ykkyKkh9SBCpwmg8",
  },
};

interface Protocol {
  network: string
}

interface Market {
  id: string;
  name: string;
  protocol: Protocol;
}

interface GraphQLData {
  markets: Market[];
}

interface GraphQLResponse {
  data?: GraphQLData;
  errors?: { message: string }[];
}

// defining headers for query
const headers: Record<string, string> = {
  "Content-Type": "application/json",
  Accept: "application/json",
};

const GET_MarketS_QUERY = `
  query GetMarkets($lastId: Bytes!) {
    markets(
      first: 1000,
      orderBy: id,
      orderDirection: asc,
      where: { id_gt: $lastId }
    ) {
      id
      name
      protocol {
        network
      }
    }
  }
`;

function isError(e: unknown): e is Error {
  return (
    typeof e === "object" &&
    e !== null &&
    "message" in e &&
    typeof (e as Error).message === "string"
  );
}

const camelCaseToSpaced = (input: string): string => {
  // This regular expression finds all occurrences where a lowercase letter or a number is directly followed by an uppercase letter and inserts a space between them.
  return input.replace(/([a-z0-9])([A-Z])/g, "$1 $2");
};

async function fetchData(
  subgraphUrl: string,
  lastId: string
): Promise<Market[]> {
  const response = await fetch(subgraphUrl, {
    method: "POST",
    headers,
    body: JSON.stringify({
      query: GET_MarketS_QUERY,
      variables: { lastId },
    }),
  });

  if (!response.ok) {
    throw new Error(`HTTP error: ${response.status}`);
  }

  const result = (await response.json()) as GraphQLResponse;
  if (result.errors) {
    console.error(`GraphQL query failed with ${result.errors.length} error(s)`);
    throw new Error(
      "GraphQL query failed - check network connectivity and API key"
    );
  }
  if (!result.data || !result.data.markets) {
    throw new Error("No Markets data found.");
  }
  return result.data.markets;
}

function prepareUrl(chainId: string, apiKey: string): string {
  const urls = SUBGRAPH_URLS[chainId];
  if (!urls || isNaN(Number(chainId))) {
    const supportedChainIds = Object.keys(SUBGRAPH_URLS).join(", ");

    throw new Error(
      `Unsupported or invalid Chain ID provided: ${chainId}. Only the following values are accepted: ${supportedChainIds}`
    );
  }
  return urls.decentralized.replace("[api-key]", encodeURIComponent(apiKey));
}

function truncateString(text: string, maxLength: number) {
  if (text.length > maxLength) {
    return text.substring(0, maxLength - 3) + "..."; // Subtract 3 for the ellipsis
  }
  return text;
}

function containsHtmlOrMarkdown(text: string): boolean {
  // Enhanced security validation
  const patterns = [
    /<[^>]+>/, // HTML tags
    /javascript:/i, // JavaScript protocol
    /data:/i, // Data protocol
    /vbscript:/i, // VBScript protocol
    /on\w+\s*=/i, // Event handlers (onclick, onload, etc.)
    /<script/i, // Script tags
    /&\w+;/, // HTML entities
    /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/, // Control characters
  ];

  return patterns.some((pattern) => pattern.test(text));
}

function isValidAddress(address: string): boolean {
  // Ethereum address validation: 42 chars, starts with 0x, hex only
  return /^0x[a-fA-F0-9]{40}$/.test(address);
}

// Local helper function used by returnTags
function transformMarketsToTags(
  chainId: string,
  Markets: Market[]
): ContractTag[] {
  const validMarkets: Market[] = [];

  Markets.forEach((Market) => {
    const MarketNameInvalid =
      containsHtmlOrMarkdown(Market.name) || !Market.name;

    const ProtocolNetworkInvalid =
      containsHtmlOrMarkdown(Market.protocol.network) || !Market.protocol.network;    

    const addressInvalid = !isValidAddress(Market.id);

    if (
      MarketNameInvalid ||
      addressInvalid ||
      ProtocolNetworkInvalid
    ) {
      console.log(
        `Market rejected due to invalid content. Market ID: ${Market.id?.substring(
          0,
          10
        )}...`
      );
    } else {
      validMarkets.push(Market);
    }
  });

  return validMarkets.map((Market) => {
    // Public Name Tag must be at most 50 characters; we reserve 7 chars for " Market" 
    const maxMarketNameLength = 43;
    const truncatedMarketName = truncateString(Market.name, maxMarketNameLength);
    const MarketName:string = Market.name

  
    return {
      "Contract Address": `eip155:${chainId}:${Market.id}`,
      "Public Name Tag": `${truncatedMarketName} Market`,
      "Project Name": "dForce",
      "UI/Website Link": "https://dforce.network/",
      "Public Note":  `A dForce yield Market named ${MarketName.indexOf("Market") !== -1 ? `${MarketName}`: `${MarketName} Market`} on ${Market.protocol.network} network`
    };

  });
  
}

// The main logic for this module
class TagService implements ITagService {
  // Using an arrow function for returnTags
  returnTags = async (
    chainId: string,
    apiKey: string
  ): Promise<ContractTag[]> => {
    // For Bytes-based IDs we must start with a valid minimal value (zero address)
    let lastId: string = "0x0000000000000000000000000000000000000000";
    let allTags: ContractTag[] = [];
    let isMore = true;

    const url = prepareUrl(chainId, apiKey);

    while (isMore) {
      try {
        const Markets = await fetchData(url, lastId);
        allTags.push(...transformMarketsToTags(chainId, Markets));

        isMore = Markets.length === 1000;
        if (isMore) {
          lastId = Markets[Markets.length - 1].id;
        }
      } catch (error) {
        if (isError(error)) {
          console.error(`An error occurred: ${error.message}`);
          throw new Error(`Failed fetching data: ${error}`); // Propagate a new error with more context
        } else {
          console.error("An unknown error occurred.");
          throw new Error(
            "An unknown error occurred during fetch operation."
          ); // Throw with a generic error message if the error type is unknown
        }
      }
    }
    return allTags;
  };
}

// Creating an instance of TagService
const tagService = new TagService();

// Exporting the returnTags method directly
export const returnTags = tagService.returnTags;
