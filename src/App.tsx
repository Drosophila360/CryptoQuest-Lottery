import { useEffect, useMemo, useState } from "react";
import {
  useAccount,
  useConnect,
  useDisconnect,
  useReadContracts,
  useSwitchChain,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";
import { formatEther, zeroAddress } from "viem";
import { anvil } from "wagmi/chains";
import { contractAddress, targetChainId } from "./config";
import { rafflesAbi } from "./rafflesAbi";

const shortenAddress = (address: string) =>
  `${address.slice(0, 6)}...${address.slice(-4)}`;

const formatCountdown = (seconds: number) => {
  if (seconds <= 0) return "Draw ready";

  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;

  return [hours, minutes, remainingSeconds]
    .map((value) => value.toString().padStart(2, "0"))
    .join(":");
};

export function App() {
  const { address, chainId, isConnected } = useAccount();
  const { connect, connectors, error: connectError, isPending: isConnecting } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain, isPending: isSwitching } = useSwitchChain();
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  const [notice, setNotice] = useState<string>();

  const contract = useMemo(
    () =>
      contractAddress
        ? {
            address: contractAddress,
            abi: rafflesAbi,
            chainId: targetChainId,
          }
        : undefined,
    [],
  );

  const reads = useReadContracts({
    contracts: contract
      ? [
          { ...contract, functionName: "getEntranceFee" },
          { ...contract, functionName: "getInterval" },
          { ...contract, functionName: "getLastTimeStamp" },
          { ...contract, functionName: "getNumberOfPlayers" },
          { ...contract, functionName: "getRaffleState" },
          { ...contract, functionName: "getRecentWinner" },
          { ...contract, functionName: "getSubscriptionId" },
          {
            ...contract,
            functionName: "getPendingWinnings",
            args: address ? [address] : [zeroAddress],
          },
        ]
      : [],
    query: {
      enabled: Boolean(contract),
      refetchInterval: 12_000,
      retry: 1,
    },
  });

  const {
    data: transactionHash,
    error: writeError,
    isPending: isSubmitting,
    reset: resetWrite,
    writeContract,
  } = useWriteContract();

  const receipt = useWaitForTransactionReceipt({
    hash: transactionHash,
  });

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (receipt.isSuccess) {
      setNotice("Transaction confirmed.");
      reads.refetch();
    }
  }, [receipt.isSuccess, reads]);

  const [entranceFee, interval, lastTimestamp, numberOfPlayers, raffleState, recentWinner, subscriptionId, pendingWinnings] =
    reads.data?.map((item) => item.result) ?? [];

  const fee = typeof entranceFee === "bigint" ? entranceFee : undefined;
  const roundInterval = typeof interval === "bigint" ? interval : undefined;
  const roundStart = typeof lastTimestamp === "bigint" ? Number(lastTimestamp) : undefined;
  const playerCount = typeof numberOfPlayers === "bigint" ? Number(numberOfPlayers) : undefined;
  const state = typeof raffleState === "number" ? raffleState : undefined;
  const winner = typeof recentWinner === "string" ? recentWinner : undefined;
  const pending = typeof pendingWinnings === "bigint" ? pendingWinnings : undefined;
  const countdown =
    roundStart && roundInterval
      ? roundStart + Number(roundInterval) - now
      : 0;
  const isWrongChain = isConnected && chainId !== targetChainId;
  const targetName = targetChainId === anvil.id ? "Anvil" : "Sepolia";
  const canInteract = Boolean(contract && isConnected && !isWrongChain);
  const isBusy = isSubmitting || receipt.isLoading;

  const enterRaffle = async () => {
    if (!contract || fee === undefined) return;

    setNotice(undefined);
    resetWrite();
    try {
      writeContract({
        ...contract,
        functionName: "enterRaffle",
        value: fee,
      });
    } catch {
      setNotice("Unable to submit the transaction.");
    }
  };

  const withdrawWinnings = async () => {
    if (!contract) return;

    setNotice(undefined);
    resetWrite();
    try {
      writeContract({
        ...contract,
        functionName: "withdrawWinnings",
      });
    } catch {
      setNotice("Unable to submit the transaction.");
    }
  };

  const errorMessage =
    writeError?.message ??
    receipt.error?.message ??
    connectError?.message ??
    reads.error?.message;

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="CryptoQuest home">
          <span className="brand-mark">CQ</span>
          <span>CryptoQuest</span>
        </a>
        <nav aria-label="Primary navigation">
          <a href="#raffle">Raffle</a>
          <a href="#how-it-works">How it works</a>
          <a href="#fairness">Fairness</a>
        </nav>
        {isConnected ? (
          <button className="wallet-button connected" type="button" onClick={() => disconnect()}>
            <span className="status-dot" />
            {shortenAddress(address ?? "")}
          </button>
        ) : (
          <button
            className="wallet-button"
            type="button"
            disabled={isConnecting || connectors.length === 0}
            onClick={() => connectors[0] && connect({ connector: connectors[0] })}
          >
            {isConnecting ? "Connecting..." : "Connect wallet"}
          </button>
        )}
      </header>

      <main id="top">
        <section className="hero">
          <div className="hero-copy">
            <p className="eyebrow"><span /> On-chain lottery protocol</p>
            <h1>
              One ticket.
              <br />
              <em>One winner.</em>
            </h1>
            <p className="hero-description">
              Enter the raffle with ETH. Chainlink VRF selects the winner transparently,
              and every payout is secured by the smart contract.
            </p>
            <div className="hero-actions">
              <a className="primary-link" href="#raffle">Enter the raffle <span>→</span></a>
              <a className="text-link" href="#how-it-works">See how it works</a>
            </div>
          </div>

          <div className="hero-orbit" aria-hidden="true">
            <div className="orbit-ring ring-one" />
            <div className="orbit-ring ring-two" />
            <div className="orb">
              <span>CRYPTOQUEST</span>
              <strong>LOTTERY</strong>
              <small>ON-CHAIN</small>
            </div>
          </div>
        </section>

        <section className="metrics" aria-label="Raffle metrics">
          <article>
            <span>Ticket price</span>
            <strong>{fee === undefined ? "—" : `${formatEther(fee)} ETH`}</strong>
          </article>
          <article>
            <span>Current entries</span>
            <strong>{playerCount ?? "—"}</strong>
          </article>
          <article>
            <span>Round status</span>
            <strong>{state === 0 ? "Open" : state === 1 ? "Drawing" : "—"}</strong>
          </article>
          <article>
            <span>Next draw</span>
            <strong>{roundStart && roundInterval ? formatCountdown(countdown) : "—"}</strong>
          </article>
        </section>

        <section className="raffle-section" id="raffle">
          <div className="section-heading">
            <p className="eyebrow"><span /> Live round</p>
            <h2>Take your chance.</h2>
            <p>Every ticket is an on-chain entry. No hidden odds, no centralized draw.</p>
          </div>

          {!contract && (
            <div className="notice warning">
              Set <code>VITE_CONTRACT_ADDRESS</code> in your environment to connect the dApp.
            </div>
          )}

          {isWrongChain && (
            <div className="notice warning">
              This dApp is configured for {targetName}.
              <button
                type="button"
                disabled={isSwitching}
                onClick={() => switchChain({ chainId: targetChainId })}
              >
                {isSwitching ? "Switching..." : `Switch to ${targetName}`}
              </button>
            </div>
          )}

          <div className="raffle-grid">
            <article className="raffle-card">
              <div className="card-top">
                <div>
                  <span className="label">Current round</span>
                  <h3>{state === 0 ? "Entries open" : "Winner being selected"}</h3>
                </div>
                <span className={`round-state ${state === 0 ? "open" : "drawing"}`}>
                  {state === 0 ? "OPEN" : "DRAWING"}
                </span>
              </div>

              <div className="ticket-display">
                <span>Ticket</span>
                <strong>{fee === undefined ? "—" : `${formatEther(fee)} ETH`}</strong>
                <small>One entry per transaction</small>
              </div>

              <div className="card-details">
                <div><span>Entries</span><strong>{playerCount ?? "—"}</strong></div>
                <div><span>Minimum pool</span><strong>{fee && playerCount !== undefined ? `${formatEther(fee * BigInt(playerCount))} ETH` : "—"}</strong></div>
                <div><span>VRF subscription</span><strong>{subscriptionId?.toString() ?? "—"}</strong></div>
              </div>

              {isConnected ? (
                <button
                  className="enter-button"
                  type="button"
                  disabled={!canInteract || isBusy || state !== 0 || fee === undefined}
                  onClick={enterRaffle}
                >
                  {isBusy ? "Confirming..." : state === 1 ? "Draw in progress" : "Enter raffle"}
                </button>
              ) : (
                <button
                  className="enter-button"
                  type="button"
                  disabled={isConnecting || connectors.length === 0}
                  onClick={() => connectors[0] && connect({ connector: connectors[0] })}
                >
                  {isConnecting ? "Connecting..." : "Connect to enter"}
                </button>
              )}

              <p className="transaction-note">
                {transactionHash ? (
                  <>Transaction <code>{shortenAddress(transactionHash)}</code></>
                ) : (
                  "Your wallet will ask you to confirm the exact ticket price."
                )}
              </p>
            </article>

            <aside className="winner-card">
              <span className="label">Latest winner</span>
              {winner && winner !== zeroAddress ? (
                <>
                  <div className="winner-avatar">{winner.slice(2, 4).toUpperCase()}</div>
                  <h3>{shortenAddress(winner)}</h3>
                  <p>Selected by verifiable on-chain randomness.</p>
                </>
              ) : (
                <>
                  <div className="winner-avatar muted">?</div>
                  <h3>No winner yet</h3>
                  <p>The first winner will appear here after the draw.</p>
                </>
              )}

              <div className="winnings-panel">
                <div>
                  <span>Your winnings</span>
                  <strong>{pending === undefined ? "—" : `${formatEther(pending)} ETH`}</strong>
                </div>
                <button
                  type="button"
                  disabled={!canInteract || isBusy || !pending || pending === 0n}
                  onClick={withdrawWinnings}
                >
                  Withdraw
                </button>
              </div>
            </aside>
          </div>

          {(notice || errorMessage) && (
            <div className={`notice ${errorMessage ? "error" : "success"}`}>
              {errorMessage ?? notice}
            </div>
          )}
        </section>

        <section className="how-section" id="how-it-works">
          <div className="section-heading">
            <p className="eyebrow"><span /> Simple by design</p>
            <h2>From ticket to winner.</h2>
          </div>
          <div className="steps">
            <article><span>01</span><h3>Connect</h3><p>Use an injected Ethereum wallet on the configured network.</p></article>
            <article><span>02</span><h3>Enter</h3><p>Pay the exact ticket fee and join the current raffle round.</p></article>
            <article><span>03</span><h3>Wait for the draw</h3><p>Chainlink Automation starts the draw when the round deadline passes.</p></article>
            <article><span>04</span><h3>Withdraw</h3><p>The winner can withdraw their credited prize at any time.</p></article>
          </div>
        </section>

        <section className="fairness-section" id="fairness">
          <div>
            <p className="eyebrow"><span /> Verifiable fairness</p>
            <h2>Randomness you can verify.</h2>
          </div>
          <p>
            CryptoQuest uses Chainlink VRF to supply tamper-resistant randomness.
            The contract records the winner, resets the round, and credits the prize
            for a separate withdrawal transaction.
          </p>
        </section>
      </main>

      <footer>
        <a className="brand" href="#top"><span className="brand-mark">CQ</span><span>CryptoQuest</span></a>
        <p>Built for transparent on-chain raffles.</p>
        <span>{targetName} · Contract {contractAddress ? shortenAddress(contractAddress) : "not configured"}</span>
      </footer>
    </div>
  );
}
