// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test, console} from "forge-std/Test.sol";
import {MyToken} from "../src/MyToken.sol";

contract MyTokenTest is Test {
    MyToken public token;
    address public owner;
    address public user1;
    address public user2;

    function setUp() public {
        owner = address(this);
        user1 = makeAddr("user1");
        user2 = makeAddr("user2");

        token = new MyToken();
    }

    function testInitialState() public view {
        assertEq(token.name(), "My Hyper Token");
        assertEq(token.symbol(), "MYT");
        assertEq(token.decimals(), 18);
        assertEq(token.totalSupply(), 1_000_000 * 10 ** 18);
        assertEq(token.balanceOf(owner), 1_000_000 * 10 ** 18);
    }

    function testTransfer() public {
        uint256 amount = 1000 * 10 ** 18;

        token.transfer(user1, amount);

        assertEq(token.balanceOf(user1), amount);
        assertEq(token.balanceOf(owner), 1_000_000 * 10 ** 18 - amount);
    }

    function testTransferFrom() public {
        uint256 amount = 1000 * 10 ** 18;


        token.approve(user1, amount);

        vm.prank(user1);
        token.transferFrom(owner, user2, amount);

        assertEq(token.balanceOf(user2), amount);
        assertEq(token.balanceOf(owner), 1_000_000 * 10 ** 18 - amount);
        assertEq(token.allowance(owner, user1), 0);
    }

    function testApproval() public {
        uint256 amount = 1000 * 10 ** 18;

        token.approve(user1, amount);

        assertEq(token.allowance(owner, user1), amount);
    }

    function testRevertWhenTransferExceedsBalance() public {
        uint256 amount = 1_000_001 * 10 ** 18; 

        vm.expectRevert();
        token.transfer(user1, amount);
    }

    function testRevertWhenTransferFromExceedsAllowance() public {
        uint256 amount = 1000 * 10 ** 18;


        vm.prank(user1);
        vm.expectRevert();
        token.transferFrom(owner, user2, amount);
    }

    function testMintEvent() public {
        vm.expectEmit(true, true, false, true);
        emit Transfer(address(0), owner, 1_000_000 * 10 ** 18);

        new MyToken();
    }

    // Test event emitters
    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(
        address indexed owner,
        address indexed spender,
        uint256 value
    );
}
