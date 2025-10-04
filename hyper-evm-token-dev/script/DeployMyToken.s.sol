// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Script} from "forge-std/Script.sol";
import {MyToken} from "../src/MyToken.sol";

contract DeployMyToken is Script {
    function run() external returns (MyToken) {
        vm.txGasPrice(1000000000);
        vm.startBroadcast(vm.envUint("PRIVATE_KEY"));

        MyToken token = new MyToken();

        vm.stopBroadcast();

        return token;
    }
}
