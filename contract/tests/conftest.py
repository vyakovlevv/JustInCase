import pytest
from pathlib import Path
from web3 import Web3
from eth_tester import EthereumTester, PyEVMBackend
import solcx

# ── Inline source files ───────────────────────────────────────────────────────

_IERC20_SOURCE = """\
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

interface IERC20 {
    function totalSupply() external view returns (uint256);
    function balanceOf(address account) external view returns (uint256);
    function transfer(address to, uint256 value) external returns (bool);
    function allowance(address owner, address spender) external view returns (uint256);
    function approve(address spender, uint256 value) external returns (bool);
    function transferFrom(address from, address to, uint256 value) external returns (bool);
}
"""

_MOCK_ERC20_SOURCE = """\
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

contract MockERC20 {
    string  public name;
    string  public symbol;
    uint8   public constant decimals = 18;
    uint256 public totalSupply;

    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);

    constructor(string memory _name, string memory _symbol, uint256 supply) {
        name = _name;
        symbol = _symbol;
        totalSupply = supply;
        balanceOf[msg.sender] = supply;
    }

    function transfer(address to, uint256 amount) external returns (bool) {
        balanceOf[msg.sender] -= amount;
        balanceOf[to] += amount;
        emit Transfer(msg.sender, to, amount);
        return true;
    }

    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        emit Approval(msg.sender, spender, amount);
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        allowance[from][msg.sender] -= amount;
        balanceOf[from] -= amount;
        balanceOf[to] += amount;
        emit Transfer(from, to, amount);
        return true;
    }
}
"""

_JUSTINCASE_SOURCE = (
    Path(__file__).parent.parent / "src" / "JustInCase.sol"
).read_text()

# ── Compilation (once per session) ────────────────────────────────────────────

@pytest.fixture(scope="session")
def compiled():
    solcx.install_solc("0.8.26", show_progress=False)
    result = solcx.compile_standard(
        {
            "language": "Solidity",
            "sources": {
                "@openzeppelin/contracts/token/ERC20/IERC20.sol": {"content": _IERC20_SOURCE},
                "MockERC20.sol": {"content": _MOCK_ERC20_SOURCE},
                "JustInCase.sol": {"content": _JUSTINCASE_SOURCE},
            },
            "settings": {
                "outputSelection": {"*": {"*": ["abi", "evm.bytecode"]}}
            },
        },
        solc_version="0.8.26",
    )

    def _artifact(file_key, contract_name):
        c = result["contracts"][file_key][contract_name]
        return {"abi": c["abi"], "bytecode": c["evm"]["bytecode"]["object"]}

    return {
        "JustInCase": _artifact("JustInCase.sol", "JustInCase"),
        "MockERC20":  _artifact("MockERC20.sol",  "MockERC20"),
    }

# ── EVM + Web3 (fresh per test) ───────────────────────────────────────────────

@pytest.fixture
def tester():
    return EthereumTester(PyEVMBackend())

@pytest.fixture
def w3(tester):
    instance = Web3(Web3.EthereumTesterProvider(tester))
    instance.eth.default_account = instance.eth.accounts[0]
    return instance

# ── Account aliases ───────────────────────────────────────────────────────────

@pytest.fixture
def owner(w3):
    return w3.eth.accounts[0]

@pytest.fixture
def heir1(w3):
    return w3.eth.accounts[1]

@pytest.fixture
def heir2(w3):
    return w3.eth.accounts[2]

@pytest.fixture
def stranger(w3):
    return w3.eth.accounts[3]

# ── Contract deployments (fresh per test) ─────────────────────────────────────

@pytest.fixture
def contract(w3, compiled, owner):
    art = compiled["JustInCase"]
    JustInCase = w3.eth.contract(abi=art["abi"], bytecode=art["bytecode"])
    receipt = w3.eth.get_transaction_receipt(
        JustInCase.constructor().transact({"from": owner})
    )
    return w3.eth.contract(address=receipt["contractAddress"], abi=art["abi"])

@pytest.fixture
def token(w3, compiled, owner):
    art = compiled["MockERC20"]
    SUPPLY = 1_000_000 * 10**18
    MockERC20 = w3.eth.contract(abi=art["abi"], bytecode=art["bytecode"])
    receipt = w3.eth.get_transaction_receipt(
        MockERC20.constructor("Mock USDC", "mUSDC", SUPPLY).transact({"from": owner})
    )
    return w3.eth.contract(address=receipt["contractAddress"], abi=art["abi"])

# ── Helpers ───────────────────────────────────────────────────────────────────

def heir_param(address, share_bps):
    return {"addr": address, "shareBps": share_bps}

def time_travel(tester, w3, seconds):
    now = w3.eth.get_block("latest")["timestamp"]
    tester.time_travel(now + seconds)
    tester.mine_block()
